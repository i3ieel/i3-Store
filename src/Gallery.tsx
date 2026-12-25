// Galeria de capturas em tela cheia: deslizar entre imagens, pinçar para
// ampliar e duplo toque para alternar o zoom.
import React, { useEffect, useRef, useState } from 'react';
import {
  Dimensions, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View,
  type ImageSourcePropType, type NativeSyntheticEvent, type NativeScrollEvent,
} from 'react-native';

const { width: W, height: H } = Dimensions.get('window');

function ZoomPage({ source }: { source: ImageSourcePropType }) {
  const [scale, setScale] = useState(1);
  const pinch = useRef<{ dist: number; base: number } | null>(null);
  const lastTap = useRef(0);

  const dist = (t: readonly any[]) =>
    Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);

  return (
    <View
      style={{ width: W, height: H, alignItems: 'center', justifyContent: 'center' }}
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
        style={{ width: W, height: H * 0.92, transform: [{ scale }] }}
      />
    </View>
  );
}

export function Gallery({
  images, index, onClose,
}: {
  images: ImageSourcePropType[];
  index: number | null;
  onClose: () => void;
}) {
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (index !== null) setPage(index);
  }, [index]);
  if (index === null) return null;
  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: index * W, y: 0 }}
          onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) =>
            setPage(Math.round(e.nativeEvent.contentOffset.x / W))
          }
        >
          {images.map((src, i) => (
            <ZoomPage key={i} source={src} />
          ))}
        </ScrollView>
        <Pressable style={styles.close} onPress={onClose} hitSlop={12} accessibilityLabel="Fechar galeria">
          <Text style={styles.closeTxt}>✕</Text>
        </Pressable>
        <View style={styles.counter}>
          <Text style={styles.counterTxt}>
            {page + 1} de {images.length} · pinçe ou toque duas vezes para ampliar
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  close: {
    position: 'absolute', top: 44, right: 18, width: 42, height: 42, borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center',
  },
  closeTxt: { color: '#fff', fontSize: 20, fontWeight: '700' },
  counter: { position: 'absolute', bottom: 34, alignSelf: 'center' },
  counterTxt: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
});
