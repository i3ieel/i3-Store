// Galeria em tela cheia: abre com fade + leve escala, fecha suave,
// deslizar entre itens. Imagem: pinçar para ampliar e duplo toque
// para alternar o zoom. Vídeo (ex.: SALTO ZERO): poster até tocar,
// reproduz/pausa no toque e no botão, tela cheia pelo player, pausa
// sozinho ao deslizar para outro item ou fechar a galeria.
import { useEvent } from 'expo';
import { VideoView, useVideoPlayer } from 'expo-video';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, Easing, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View,
  useWindowDimensions,
  type ImageSourcePropType, type NativeSyntheticEvent, type NativeScrollEvent,
} from 'react-native';
import { CloseIcon, PressScale, isReducedMotion } from './components';
import type { GalleryMedia } from './meta';

function ZoomPage({
  source, width, height,
}: {
  source: ImageSourcePropType;
  width: number;
  height: number;
}) {
  const [scale, setScale] = useState(1);
  const pinch = useRef<{ dist: number; base: number } | null>(null);
  const lastTap = useRef(0);

  const dist = (t: readonly any[]) =>
    Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);

  return (
    <View
      style={{ width, height, alignItems: 'center', justifyContent: 'center' }}
      onTouchStart={(e) => {
        const t = e.nativeEvent.touches;
        if (t.length === 2) pinch.current = { dist: dist(t), base: scale };
      }}
      onTouchMove={(e) => {
        const t = e.nativeEvent.touches;
        if (t.length === 2 && pinch.current) {
          const next = pinch.current.base * (dist(t) / pinch.current.dist);
          setScale(Math.min(4, Math.max(1, next)));
        }
      }}
      onTouchEnd={(e) => {
        if (e.nativeEvent.touches.length < 2) pinch.current = null;
        if (e.nativeEvent.changedTouches.length === 1) {
          const now = Date.now();
          if (now - lastTap.current < 300) {
            setScale((s) => (s > 1 ? 1 : 2.5));
            lastTap.current = 0;
          } else {
            lastTap.current = now;
          }
        }
      }}
    >
      <Image
        source={source}
        resizeMode="contain"
        style={{ width, height: height * 0.92, transform: [{ scale }] }}
      />
    </View>
  );
}

function VideoPage({
  item, width, height, active,
}: {
  item: GalleryMedia;
  width: number;
  height: number;
  /** Slide atual e galeria aberta: só então o vídeo pode tocar. */
  active: boolean;
}) {
  const player = useVideoPlayer(item.videoUri ?? null, (p) => {
    p.loop = false;
  });
  const { isPlaying } = useEvent(player, 'playingChange', {
    isPlaying: player.playing,
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const viewRef = useRef<VideoView>(null);
  const failed = status === 'error';
  // Altura do quadro pelo aspecto do vídeo (16:9 na largura da tela).
  const videoH = Math.min(height * 0.72, width / (item.aspect || 1.778));

  // Entrou no slide (toque direto no vídeo ou deslize até ele): toca.
  // Saiu do slide ou fechou a galeria: pausa na hora.
  useEffect(() => {
    if (active && !failed) player.play();
    else player.pause();
  }, [active, failed, player]);

  const toggle = useCallback(() => {
    if (failed) return;
    if (player.playing) player.pause();
    else player.play();
  }, [failed, player]);

  return (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={
          failed
            ? 'Vídeo indisponível'
            : isPlaying
              ? `Pausar vídeo: ${item.caption}`
              : `Reproduzir vídeo: ${item.caption}`
        }
        style={{ width, height: videoH }}
      >
        {failed ? (
          <>
            <Image
              source={item.image}
              resizeMode="cover"
              style={{ width, height: videoH }}
            />
            <View style={styles.videoError}>
              <Text style={styles.videoErrorTxt}>
                Não consegui carregar o vídeo agora. Confira a conexão e tente de novo.
              </Text>
            </View>
          </>
        ) : (
          <VideoView
            ref={viewRef}
            player={player}
            style={{ width, height: videoH }}
            contentFit="contain"
            nativeControls={false}
            fullscreenOptions={{ enable: true }}
          />
        )}
        {!isPlaying && !failed ? (
          <View style={styles.playOverlay} pointerEvents="none">
            <View style={styles.playCircle}>
              <Text style={styles.playGlyph}>▶</Text>
            </View>
          </View>
        ) : null}
      </Pressable>
      {!failed ? (
        <View style={[styles.videoBar, { width }]}>
          <PressScale
            style={styles.videoBtn}
            onPress={toggle}
            hitSlop={10}
            accessibilityLabel={isPlaying ? 'Pausar vídeo' : 'Reproduzir vídeo'}
          >
            <Text style={styles.videoBtnTxt}>{isPlaying ? '❚❚' : '▶'}</Text>
          </PressScale>
          <Text style={styles.videoCaption} numberOfLines={1}>
            {item.caption}
          </Text>
          <PressScale
            style={styles.videoBtn}
            onPress={() => void viewRef.current?.enterFullscreen().catch(() => {})}
            hitSlop={10}
            accessibilityLabel="Vídeo em tela cheia"
          >
            <Text style={styles.videoBtnTxt}>⛶</Text>
          </PressScale>
        </View>
      ) : null}
    </View>
  );
}

export function Gallery({
  items, index, onClose,
}: {
  items: GalleryMedia[];
  index: number | null;
  onClose: () => void;
}) {
  const { width: W, height: H } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);
  const progress = useState(() => new Animated.Value(0))[0];
  // RN 0.88: o ref do ScrollView expõe scrollTo via ScrollViewInstance.
  const scrollRef = useRef<any>(null);
  const closingRef = useRef(false);

  // Entrada: fade + leve escala (a foto "cresce" até a tela cheia).
  useEffect(() => {
    if (index === null) return;
    closingRef.current = false;
    setClosing(false);
    setPage(index);
    setMounted(true);
    progress.setValue(isReducedMotion() ? 1 : 0);
    Animated.timing(progress, {
      toValue: 1, duration: isReducedMotion() ? 0 : 300,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
    // Garante a página tocada mesmo se o contentOffset inicial falhar.
    const t = setTimeout(() => {
      scrollRef.current?.scrollTo({ x: index * W, y: 0, animated: false });
    }, 0);
    return () => clearTimeout(t);
  }, [index, progress, W]);

  // Saída suave antes de avisar o pai (que desmonta a galeria).
  // closing pausa o vídeo já no início da saída.
  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    Animated.timing(progress, {
      toValue: 0, duration: isReducedMotion() ? 0 : 230,
      easing: Easing.in(Easing.cubic), useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        setMounted(false);
        onClose();
      }
    });
  }, [onClose, progress]);

  if (index === null || !mounted) return null;
  const current = items[page];
  return (
    <Modal visible transparent animationType="none" onRequestClose={close}>
      <Animated.View
        style={[
          styles.root,
          {
            opacity: progress,
            transform: [{
              scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }),
            }],
          },
        ]}
      >
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: index * W, y: 0 }}
          onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) =>
            setPage(Math.round(e.nativeEvent.contentOffset.x / W))
          }
        >
          {items.map((item, i) =>
            item.type === 'video' ? (
              <VideoPage
                key={i}
                item={item}
                width={W}
                height={H}
                active={mounted && !closing && page === i}
              />
            ) : (
              <ZoomPage key={i} source={item.image} width={W} height={H} />
            ),
          )}
        </ScrollView>
        <View style={styles.closeWrap}>
          <PressScale
            style={styles.close}
            onPress={close}
            hitSlop={12}
            accessibilityLabel="Fechar galeria"
          >
            <CloseIcon color="#fff" size={18} />
          </PressScale>
        </View>
        <View style={styles.counter}>
          <Text style={styles.counterTxt}>
            {page + 1} de {items.length}
            {current?.type === 'video'
              ? ' · toque para pausar'
              : ' · pinçe ou toque duas vezes para ampliar'}
          </Text>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  closeWrap: { position: 'absolute', top: 44, right: 18 },
  close: {
    width: 42, height: 42, borderRadius: 21, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center', justifyContent: 'center',
  },
  counter: {
    position: 'absolute', bottom: 34, alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 16,
    paddingHorizontal: 14, paddingVertical: 7,
  },
  counterTxt: { color: 'rgba(255,255,255,0.92)', fontSize: 13 },
  playOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center',
  },
  playCircle: {
    width: 68, height: 68, borderRadius: 34,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center', justifyContent: 'center',
  },
  playGlyph: { color: '#fff', fontSize: 28, marginLeft: 4 },
  videoBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, paddingTop: 12,
  },
  videoBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center', justifyContent: 'center',
  },
  videoBtnTxt: { color: '#fff', fontSize: 17 },
  videoCaption: { flex: 1, color: 'rgba(255,255,255,0.92)', fontSize: 14 },
  videoError: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 28,
  },
  videoErrorTxt: {
    color: '#fff', fontSize: 15, lineHeight: 21, textAlign: 'center',
  },
});
