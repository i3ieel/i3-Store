// Notas e avaliações + comentários (mesmos dados do site), no estilo da
// referência aprovada adaptado ao tema claro verde/dourado: resumo com
// média e barras reais, carrossel horizontal de comentários espiando o
// próximo e janela completa com chips de filtro e ordenação.
// O carrossel e a janela completa são duas renderizações dos mesmos
// dados: cada uma tem identidade e handlers próprios (menu, respostas,
// editor), para um toque numa nunca abrir o editor na outra.
// Uma avaliação por perfil em cada aplicativo, editável; estrelas em
// rascunho só viram nota ao salvar — fechar sem salvar reverte.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, Easing, Modal, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import {
  deleteReply, deleteReview, friendlyApiError, postReply, postReview, postVote,
} from './api';
import {
  AnimatedCollapse, AppIcon, Avatar, BackButton, CheckIcon, CircleArrow,
  DotsIcon, PressScale, Sheet, SortIcon, Stars, animateLayout, isReducedMotion,
} from './components';
import type { CloudUser } from './firebase';
import { C } from './theme';
import type { AppStats, CatalogApp, Review } from './types';
import { fmtDateShort, relativeDayLabel } from './utils';

type Filter = 'all' | 'positive' | 'negative' | 1 | 2 | 3 | 4 | 5;
type Sort = 'relevant' | 'recent' | 'oldest';
type Scope = 'carousel' | 'full';

const RATING_LABELS = ['', 'Péssimo', 'Ruim', 'Regular', 'Bom', 'Ótimo'];
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'positive', label: 'Positivas' },
  { key: 'negative', label: 'Críticas' },
  { key: 5, label: '5 ★' },
  { key: 4, label: '4 ★' },
  { key: 3, label: '3 ★' },
  { key: 2, label: '2 ★' },
  { key: 1, label: '1 ★' },
];
const SORTS: { key: Sort; label: string }[] = [
  { key: 'relevant', label: 'Mais relevantes' },
  { key: 'recent', label: 'Mais recentes' },
  { key: 'oldest', label: 'Mais antigos' },
];

/** Barra da distribuição enchendo suave até o valor real. */
function DistBar({ pct, index }: { pct: number; index: number }) {
  const w = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(w, {
      toValue: pct,
      duration: isReducedMotion() ? 0 : 520,
      delay: isReducedMotion() ? 0 : index * 60,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [pct, index, w]);
  return (
    <View style={styles.distTrack}>
      <Animated.View
        style={[
          styles.distFill,
          { width: w.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) },
        ]}
      />
    </View>
  );
}


/**
 * Mãozinha desenhada (sem emoji): vazada (só contorno) sem voto e
 * preenchida com cor ao votar — verde no like, vermelho no dislike.
 */
function ThumbIcon({ kind, filled }: { kind: 'up' | 'down'; filled: boolean }) {
  const color = kind === 'up' ? C.green : C.danger;
  const part = {
    position: 'absolute' as const,
    borderWidth: 1.8,
    borderColor: filled ? color : C.mut,
    backgroundColor: filled ? color : 'transparent',
  };
  return (
    <View
      style={{
        width: 24, height: 24,
        transform: [{ rotate: kind === 'down' ? '180deg' : '0deg' }],
      }}
    >
      {/* pulso */}
      <View style={[part, { left: 1, top: 11, width: 6, height: 11, borderRadius: 2 }]} />
      {/* mão fechada */}
      <View style={[part, { left: 8, top: 10, width: 14, height: 12, borderRadius: 4 }]} />
      {/* polegar para cima */}
      <View
        style={[
          part,
          {
            left: 8, top: 0, width: 7, height: 13, borderRadius: 4,
            transform: [{ rotate: '-16deg' }],
          },
        ]}
      />
    </View>
  );
}

/** Polegar de voto com pop ao votar/desvotar. */
function ThumbButton({
  kind, count, voted, onPress,
}: {
  kind: 'up' | 'down';
  count?: number;
  voted: boolean;
  onPress: () => void;
}) {
  const scale = useState(() => new Animated.Value(1))[0];
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (isReducedMotion()) return;
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.35, useNativeDriver: true, speed: 55, bounciness: 9 }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 32, bounciness: 5 }),
    ]).start();
  }, [voted, scale]);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityState={{ selected: voted }}
      accessibilityLabel={kind === 'up' ? 'Achei útil' : 'Não achei útil'}
      style={styles.thumbBtn}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <ThumbIcon kind={kind} filled={voted} />
      </Animated.View>
      {count !== undefined ? (
        <Text
          style={[
            styles.thumbCount,
            voted && { color: kind === 'up' ? C.green : C.danger },
          ]}
        >
          {count}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Rótulo da nota escolhida (Péssimo…Ótimo) com entrada suave. */
function RatingLabel({ stars }: { stars: number }) {
  const anim = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    anim.setValue(isReducedMotion() ? 1 : 0);
    Animated.spring(anim, {
      toValue: 1, useNativeDriver: true, speed: 34, bounciness: 7,
    }).start();
  }, [stars, anim]);
  return (
    <Animated.View
      style={[
        styles.ratingPill,
        {
          opacity: anim,
          transform: [{
            scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }),
          }],
        },
      ]}
    >
      <Text style={styles.ratingPillTxt}>{RATING_LABELS[stars]}</Text>
    </Animated.View>
  );
}

export function Reviews({
  app, stats, user, onRequireLogin, reload, formRequest, onFormClose,
  registerBack,
}: {
  app: CatalogApp;
  stats: AppStats | null;
  user: CloudUser | null;
  onRequireLogin: () => void;
  reload: () => Promise<void>;
  /** Pedido vindo das estrelas/"Escreva uma resenha" do topo da página. */
  formRequest?: { stars: number | null; nonce: number } | null;
  /** Formulário fechou (salvando ou não): o rascunho do topo reverte. */
  onFormClose?: () => void;
  /** Registra o voltar da janela completa na pilha do voltar Android. */
  registerBack?: (fn: (() => boolean) | null) => void;
}) {
  const { width: SCREEN_W } = useWindowDimensions();
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('relevant');
  const [sortOpen, setSortOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formStars, setFormStars] = useState(5);
  const [formText, setFormText] = useState('');
  const [busy, setBusy] = useState(false);

  // Estado por renderização: carrossel e janela completa nunca se misturam.
  const [menuFor, setMenuFor] = useState<Record<Scope, string | null>>({
    carousel: null, full: null,
  });
  const [replyTo, setReplyTo] = useState<Record<Scope, string | null>>({
    carousel: null, full: null,
  });
  const [replyText, setReplyText] = useState<Record<Scope, string>>({
    carousel: '', full: '',
  });
  const [editReplyId, setEditReplyId] = useState<Record<Scope, string | null>>({
    carousel: null, full: null,
  });
  const [expanded, setExpanded] = useState<Record<Scope, Record<string, boolean>>>({
    carousel: {}, full: {},
  });

  const reviews = stats?.reviews ?? [];
  const mine = reviews.find((r) => r.mine) ?? null;
  const dist = useMemo(() => {
    const d = [0, 0, 0, 0, 0];
    for (const r of reviews) if (r.stars >= 1 && r.stars <= 5) d[r.stars - 1]++;
    return d;
  }, [reviews]);

  const byRelevance = useCallback(
    (list: Review[]) =>
      [...list].sort(
        (a, b) =>
          b.helpfulUp - b.helpfulDown - (a.helpfulUp - a.helpfulDown) ||
          b.createdAt.localeCompare(a.createdAt),
      ),
    [],
  );
  // Carrossel: todas, mais relevantes primeiro (filtro é da janela completa).
  const carouselReviews = useMemo(() => byRelevance(reviews), [reviews, byRelevance]);
  const visible = useMemo(() => {
    let list = [...reviews];
    if (filter === 'positive') list = list.filter((r) => r.stars >= 4);
    else if (filter === 'negative') list = list.filter((r) => r.stars <= 2);
    else if (typeof filter === 'number') list = list.filter((r) => r.stars === filter);
    if (sort === 'recent') list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else if (sort === 'oldest') list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    else list = byRelevance(list);
    return list;
  }, [reviews, filter, sort, byRelevance]);

  /* ---------------- Janela completa (deslize lateral) ---------------- */
  const [fullMounted, setFullMounted] = useState(false);
  const fullX = useState(() => new Animated.Value(SCREEN_W))[0];
  const fullOpenRef = useRef(false);
  const openFull = useCallback(() => {
    fullOpenRef.current = true;
    setFullMounted(true);
    fullX.setValue(isReducedMotion() ? 0 : SCREEN_W);
    Animated.timing(fullX, {
      toValue: 0, duration: isReducedMotion() ? 0 : 320,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
  }, [fullX, SCREEN_W]);
  const closeFull = useCallback(() => {
    if (!fullOpenRef.current) return;
    fullOpenRef.current = false;
    Animated.timing(fullX, {
      toValue: SCREEN_W, duration: isReducedMotion() ? 0 : 270,
      easing: Easing.in(Easing.cubic), useNativeDriver: true,
    }).start(({ finished }) => { if (finished) setFullMounted(false); });
  }, [fullX, SCREEN_W]);

  // Voltar do Android fecha a janela completa antes da página do app
  // (a página atrás continua montada, na mesma rolagem).
  useEffect(() => {
    registerBack?.(() => {
      if (fullOpenRef.current) { closeFull(); return true; }
      return false;
    });
    return () => registerBack?.(null);
  }, [registerBack, closeFull]);

  /* ---------------- Formulário de avaliação ---------------- */
  const closeForm = useCallback(() => {
    setFormOpen(false);
    onFormClose?.();
  }, [onFormClose]);

  const openForm = useCallback(
    (presetStars?: number | null) => {
      if (!user) {
        // Sem login não há formulário: o rascunho das estrelas reverte.
        onFormClose?.();
        onRequireLogin();
        return;
      }
      setFormStars(presetStars ?? mine?.stars ?? 5);
      setFormText(mine?.text ?? '');
      setFormOpen(true);
    },
    [user, mine, onRequireLogin, onFormClose],
  );

  // Estrelas do topo / "Escreva uma resenha": abre o mesmo formulário.
  const lastNonce = useRef(0);
  useEffect(() => {
    if (!formRequest || formRequest.nonce === lastNonce.current) return;
    lastNonce.current = formRequest.nonce;
    openForm(formRequest.stars);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formRequest?.nonce]);

  async function submitReview() {
    setBusy(true);
    try {
      await postReview(app.id, formStars, formText.trim().slice(0, 500));
      await reload();
      closeForm();
    } catch (e) {
      Alert.alert('Avaliação', friendlyApiError(e));
    } finally {
      setBusy(false);
    }
  }

  function confirmDeleteReview() {
    Alert.alert('Apagar sua avaliação?', 'Ela some da loja, junto com respostas e votos ligados a ela.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar', style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await deleteReview(app.id);
            await reload();
            closeForm();
          } catch (e) {
            Alert.alert('Avaliação', friendlyApiError(e));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  /* ---------------- Votos e respostas ---------------- */
  async function vote(r: Review, v: 'up' | 'down') {
    if (!user) return onRequireLogin();
    try {
      await postVote(app.id, r.id, r.myVote === v ? null : v);
      await reload();
    } catch (e) {
      Alert.alert('Voto', friendlyApiError(e));
    }
  }

  function startReply(scope: Scope, r: Review) {
    if (!user) return onRequireLogin();
    animateLayout();
    setMenuFor((m) => ({ ...m, [scope]: null }));
    setReplyTo((m) => ({ ...m, [scope]: m[scope] === r.id && !editReplyId[scope] ? null : r.id }));
    setEditReplyId((m) => ({ ...m, [scope]: null }));
    setReplyText((m) => ({ ...m, [scope]: '' }));
  }

  async function submitReply(scope: Scope, r: Review) {
    const text = replyText[scope].trim().slice(0, 500);
    if (!text) return;
    setBusy(true);
    try {
      await postReply(app.id, r.id, text, editReplyId[scope] ?? undefined);
      setReplyTo((m) => ({ ...m, [scope]: null }));
      setReplyText((m) => ({ ...m, [scope]: '' }));
      setEditReplyId((m) => ({ ...m, [scope]: null }));
      setExpanded((m) => ({ ...m, [scope]: { ...m[scope], [r.id]: true } }));
      await reload();
    } catch (e) {
      Alert.alert('Comentário', friendlyApiError(e));
    } finally {
      setBusy(false);
    }
  }

  function confirmDeleteReply(replyId: string) {
    Alert.alert('Apagar seu comentário?', 'Ele some desta conversa.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar', style: 'destructive',
        onPress: async () => {
          try {
            await deleteReply(app.id, replyId);
            await reload();
          } catch (e) {
            Alert.alert('Comentário', friendlyApiError(e));
          }
        },
      },
    ]);
  }

  const filterLabel = FILTERS.find((f) => f.key === filter)?.label ?? 'Todos';
  const sortLabel = SORTS.find((s) => s.key === sort)?.label ?? 'Mais relevantes';
  const cardW = Math.min(360, SCREEN_W - 64);
  const cardGap = 12;

  /* ---------------- Peças por renderização (scope) ---------------- */

  function renderMenu(scope: Scope, r: Review) {
    const open = menuFor[scope] === r.id;
    return (
      <AnimatedCollapse open={open}>
        <View style={styles.menuCard}>
          <Pressable style={styles.menuItem} onPress={() => startReply(scope, r)}>
            <Text style={styles.menuTxt}>Responder</Text>
          </Pressable>
          {r.mine ? (
            <>
              <Pressable
                style={styles.menuItem}
                onPress={() => {
                  setMenuFor((m) => ({ ...m, [scope]: null }));
                  openForm(r.stars);
                }}
              >
                <Text style={styles.menuTxt}>Editar minha avaliação</Text>
              </Pressable>
              <Pressable
                style={styles.menuItem}
                onPress={() => {
                  setMenuFor((m) => ({ ...m, [scope]: null }));
                  confirmDeleteReview();
                }}
              >
                <Text style={[styles.menuTxt, { color: C.danger }]}>Apagar minha avaliação</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </AnimatedCollapse>
    );
  }

  function renderReplies(scope: Scope, r: Review) {
    return (
      <>
        {r.replies.length > 0 ? (
          <Pressable
            onPress={() => {
              animateLayout();
              setExpanded((m) => ({
                ...m,
                [scope]: { ...m[scope], [r.id]: !m[scope][r.id] },
              }));
            }}
            hitSlop={6}
          >
            <Text style={styles.replyLink}>
              {expanded[scope][r.id] ? 'Ocultar' : 'Ver'} {r.replies.length} resposta
              {r.replies.length > 1 ? 's' : ''}
            </Text>
          </Pressable>
        ) : null}

        {expanded[scope][r.id] &&
          r.replies.map((rp) => (
            <View key={`${scope}-reply-${rp.id}`} style={styles.reply}>
              <Avatar name={rp.name} photo={rp.photo} size={30} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rName}>
                  {rp.name}{rp.mine ? ' (você)' : ''}{' '}
                  <Text style={styles.rDate}>
                    {fmtDateShort(rp.createdAt)}{rp.edited ? ' · editado' : ''}
                  </Text>
                </Text>
                <Text style={styles.rText}>{rp.text}</Text>
                {rp.mine ? (
                  <View style={{ flexDirection: 'row', gap: 18, marginTop: 2 }}>
                    <Pressable
                      onPress={() => {
                        animateLayout();
                        setReplyTo((m) => ({ ...m, [scope]: r.id }));
                        setEditReplyId((m) => ({ ...m, [scope]: rp.id }));
                        setReplyText((m) => ({ ...m, [scope]: rp.text }));
                      }}
                      hitSlop={6}
                    >
                      <Text style={styles.replyLink}>Editar</Text>
                    </Pressable>
                    <Pressable onPress={() => confirmDeleteReply(rp.id)} hitSlop={6}>
                      <Text style={[styles.replyLink, { color: C.danger }]}>Apagar</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            </View>
          ))}

        {replyTo[scope] === r.id ? (
          <View style={styles.replyBox}>
            <TextInput
              value={replyText[scope]}
              onChangeText={(t) =>
                setReplyText((m) => ({ ...m, [scope]: t.slice(0, 500) }))
              }
              placeholder={editReplyId[scope] ? 'Editar seu comentário…' : 'Escreva uma resposta…'}
              placeholderTextColor={C.mut}
              multiline
              style={styles.input}
            />
            <View style={styles.replyActions}>
              <Text style={styles.charCount}>{replyText[scope].length}/500</Text>
              <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
                <Pressable
                  onPress={() => {
                    animateLayout();
                    setReplyTo((m) => ({ ...m, [scope]: null }));
                    setEditReplyId((m) => ({ ...m, [scope]: null }));
                  }}
                  hitSlop={6}
                >
                  <Text style={styles.replyLink}>Cancelar</Text>
                </Pressable>
                <Pressable
                  style={[styles.sendBtn, (!replyText[scope].trim() || busy) && { opacity: 0.5 }]}
                  onPress={() => void submitReply(scope, r)}
                >
                  <Text style={styles.sendTxt}>{editReplyId[scope] ? 'Salvar' : 'Enviar'}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}
      </>
    );
  }

  function renderHead(scope: Scope, r: Review, avatarSize: number) {
    const rel = relativeDayLabel(r.createdAt);
    return (
      <>
        <View style={styles.reviewHead}>
          <Avatar name={r.name} photo={r.photo} size={avatarSize} />
          <Text style={[styles.rName, { flex: 1 }]} numberOfLines={1}>
            {r.name}{r.mine ? ' (você)' : ''}
          </Text>
          <Pressable
            onPress={() =>
              setMenuFor((m) => ({ ...m, [scope]: m[scope] === r.id ? null : r.id }))
            }
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Opções da avaliação de ${r.name}`}
            accessibilityState={{ expanded: menuFor[scope] === r.id }}
            style={styles.dotsBtn}
          >
            <DotsIcon color={C.mut} size={20} />
          </Pressable>
        </View>
        {renderMenu(scope, r)}
        <View style={styles.starsDateRow}>
          <Stars value={r.stars} size={14} />
          <Text style={styles.rDate}>
            {fmtDateShort(r.createdAt)}{r.edited ? ' · editado' : ''}
          </Text>
          {rel ? (
            <View style={styles.relBadge}>
              <Text style={styles.relBadgeTxt}>{rel}</Text>
            </View>
          ) : null}
        </View>
      </>
    );
  }

  function renderCarouselCard(r: Review) {
    return (
      <View key={`carousel-${r.id}`} style={[styles.card, { width: cardW }]}>
        {renderHead('carousel', r, 36)}
        {r.text ? (
          <Text style={styles.rText} numberOfLines={5} ellipsizeMode="tail">
            {r.text}
          </Text>
        ) : (
          <Text style={[styles.rText, { color: C.mut }]}>Avaliação sem comentário.</Text>
        )}
        {renderReplies('carousel', r)}
        <View style={{ flex: 1 }} />
        <View style={styles.usefulRow}>
          <Text style={styles.usefulQ}>Você achou esta avaliação útil?</Text>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <ThumbButton
              kind="up"
              count={r.helpfulUp}
              voted={r.myVote === 'up'}
              onPress={() => void vote(r, 'up')}
            />
            <ThumbButton
              kind="down"
              count={r.helpfulDown}
              voted={r.myVote === 'down'}
              onPress={() => void vote(r, 'down')}
            />
          </View>
        </View>
      </View>
    );
  }

  function renderFullItem(r: Review) {
    return (
      <View key={`full-${r.id}`} style={styles.fullItem}>
        {renderHead('full', r, 40)}
        {r.text ? <Text style={styles.rText}>{r.text}</Text> : null}
        {r.helpfulUp > 0 ? (
          <Text style={styles.helpfulCount}>
            {r.helpfulUp} pessoa{r.helpfulUp > 1 ? 's acharam' : ' achou'} esta avaliação útil
          </Text>
        ) : null}
        <View style={styles.usefulRow}>
          <Text style={styles.usefulQ}>Você achou este comentário útil?</Text>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <ThumbButton
              kind="up"
              count={r.helpfulUp}
              voted={r.myVote === 'up'}
              onPress={() => void vote(r, 'up')}
            />
            <ThumbButton
              kind="down"
              count={r.helpfulDown}
              voted={r.myVote === 'down'}
              onPress={() => void vote(r, 'down')}
            />
          </View>
        </View>
        <Pressable onPress={() => startReply('full', r)} hitSlop={6}>
          <Text style={styles.replyLink}>Responder</Text>
        </Pressable>
        {renderReplies('full', r)}
      </View>
    );
  }

  return (
    <View>
      <Pressable
        style={styles.headRow}
        onPress={openFull}
        accessibilityRole="button"
        accessibilityLabel="Notas e avaliações — ver todas"
      >
        <Text style={styles.title}>Notas e avaliações</Text>
        <CircleArrow />
      </Pressable>
      <Text style={styles.subtitle}>
        As avaliações são de quem baixou pela i3-Store e pelo site.
      </Text>

      {!stats ? (
        <ActivityIndicator color={C.green} style={{ marginVertical: 18 }} />
      ) : stats.ratingCount === 0 ? (
        <View style={styles.emptyCard}>
          <Stars value={0} size={34} />
          <Text style={styles.emptyTitle}>Ainda sem avaliações</Text>
          <Text style={styles.emptyTxt}>Seja o primeiro a avaliar o {app.name}.</Text>
        </View>
      ) : (
        <>
          <View style={styles.summary}>
            <View style={{ alignItems: 'center', minWidth: 92 }}>
              <Text style={styles.avg}>{stats.ratingAvg.toFixed(1).replace('.', ',')}</Text>
              <Stars value={stats.ratingAvg} size={16} />
              <Text style={styles.count}>
                {stats.ratingCount} avaliaç{stats.ratingCount === 1 ? 'ão' : 'ões'}
              </Text>
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              {[5, 4, 3, 2, 1].map((n, i) => {
                const c = dist[n - 1];
                const pct = stats.ratingCount ? (c / stats.ratingCount) * 100 : 0;
                return (
                  <View key={n} style={styles.distRow}>
                    <Text style={styles.distLabel}>{n}</Text>
                    <DistBar pct={pct} index={i} />
                    <Text style={styles.distCount}>{c}</Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Carrossel de comentários: encaixe suave espiando o próximo */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            nestedScrollEnabled
            directionalLockEnabled
            disableIntervalMomentum
            decelerationRate="fast"
            snapToOffsets={[
              ...carouselReviews.map((_, i) => i * (cardW + cardGap)),
              carouselReviews.length * (cardW + cardGap),
            ]}
            style={styles.carousel}
            contentContainerStyle={styles.carouselContent}
          >
            {carouselReviews.map((r) => renderCarouselCard(r))}
            <PressScale
              onPress={openFull}
              accessibilityLabel="Ver todas as avaliações"
              style={styles.seeAllCard}
            >
              <CircleArrow size={46} />
              <Text style={styles.seeAllTxt}>Ver todas as avaliações</Text>
            </PressScale>
          </ScrollView>
        </>
      )}

      {/* Sem avaliação própria: convite para avaliar. Com avaliação, a
          edição fica nos três pontinhos do card e nas estrelas do topo. */}
      {!mine ? (
        <View style={{ alignItems: 'center' }}>
          <PressScale style={styles.rateBtn} onPress={() => openForm()}>
            <Text style={styles.rateBtnTxt}>Avaliar este aplicativo</Text>
          </PressScale>
        </View>
      ) : null}

      {/* Janela completa de comentários (deslize lateral) */}
      {fullMounted ? (
        <Modal visible transparent animationType="none" onRequestClose={closeFull}>
          <Animated.View
            style={[styles.fullRoot, { transform: [{ translateX: fullX }] }]}
          >
            <ScrollView
              contentContainerStyle={styles.fullContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.fullHead}>
                <BackButton onPress={closeFull} />
                <AppIcon app={app} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.fullName} numberOfLines={1}>
                    {app.name}
                    {stats && stats.ratingCount > 0
                      ? `  ${stats.ratingAvg.toFixed(1).replace('.', ',')} ★`
                      : ''}
                  </Text>
                  <Text style={styles.fullSub}>Notas e avaliações</Text>
                </View>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                nestedScrollEnabled
                directionalLockEnabled
                style={styles.chipsScroll}
                contentContainerStyle={styles.chipsContent}
              >
                {FILTERS.map((f) => {
                  const on = filter === f.key;
                  return (
                    <PressScale
                      key={String(f.key)}
                      onPress={() => setFilter(f.key)}
                      accessibilityLabel={`Filtrar: ${f.label}`}
                      accessibilityState={{ selected: on }}
                      style={[styles.chip, on && styles.chipOn]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {on ? <CheckIcon color="#fff" size={13} /> : null}
                        <Text style={[styles.chipTxt, on && { color: '#fff' }]}>{f.label}</Text>
                      </View>
                    </PressScale>
                  );
                })}
              </ScrollView>

              <View style={styles.sortRow}>
                <Text style={styles.filterActive}>{filterLabel}</Text>
                <Pressable
                  style={styles.sortBtn}
                  onPress={() => setSortOpen((o) => !o)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Ordenar: ${sortLabel}`}
                  accessibilityState={{ expanded: sortOpen }}
                >
                  <Text style={styles.sortTxt}>{sortLabel}</Text>
                  <SortIcon color={C.mut} size={17} />
                </Pressable>
              </View>
              <AnimatedCollapse open={sortOpen}>
                <View style={styles.sortCard}>
                  {SORTS.map((s) => {
                    const on = sort === s.key;
                    return (
                      <Pressable
                        key={s.key}
                        style={styles.menuItem}
                        onPress={() => {
                          setSort(s.key);
                          setSortOpen(false);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <View style={{ width: 16, alignItems: 'center' }}>
                            {on ? <CheckIcon color={C.green} size={14} /> : null}
                          </View>
                          <Text style={[styles.menuTxt, on && { color: C.green, fontWeight: '700' }]}>
                            {s.label}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </AnimatedCollapse>

              {!stats ? (
                <ActivityIndicator color={C.green} style={{ marginVertical: 24 }} />
              ) : stats.ratingCount === 0 ? (
                <View style={styles.emptyCard}>
                  <Stars value={0} size={34} />
                  <Text style={styles.emptyTitle}>Ainda sem avaliações</Text>
                  <Text style={styles.emptyTxt}>
                    Quando alguém avaliar o {app.name}, a avaliação aparece aqui.
                  </Text>
                </View>
              ) : visible.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>Nada por aqui</Text>
                  <Text style={styles.emptyTxt}>
                    Nenhuma avaliação com o filtro “{filterLabel}”.
                  </Text>
                  <PressScale
                    style={styles.clearFilterBtn}
                    onPress={() => setFilter('all')}
                  >
                    <Text style={styles.clearFilterTxt}>Ver todas</Text>
                  </PressScale>
                </View>
              ) : (
                visible.map((r) => renderFullItem(r))
              )}
            </ScrollView>
          </Animated.View>
        </Modal>
      ) : null}

      {/* Card de avaliação: sobe suave, estrelas grandes em cascata */}
      <Sheet
        visible={formOpen}
        onClose={closeForm}
        title={mine ? 'Sua avaliação' : `Avaliar ${app.name}`}
        subtitle="Uma avaliação por perfil — dá para editar depois"
      >
        <View style={styles.formHead}>
          <AppIcon app={app} size={52} />
          <View style={{ flex: 1 }}>
            <Text style={styles.formAppName}>{app.name}</Text>
            <Text style={styles.formAppSub}>Gabriel · {app.category}</Text>
          </View>
          <RatingLabel stars={formStars} />
        </View>
        <View style={{ alignItems: 'center', paddingVertical: 14 }}>
          <Stars value={formStars} size={44} onPick={setFormStars} />
        </View>
        <TextInput
          value={formText}
          onChangeText={(t) => setFormText(t.slice(0, 500))}
          placeholder="Conte como foi usar (opcional)…"
          placeholderTextColor={C.mut}
          multiline
          style={styles.formInput}
        />
        <Text style={styles.charCountDark}>{formText.length}/500</Text>
        <View style={styles.formActions}>
          <View style={{ flex: 1 }}>
            <PressScale style={styles.cancelBtn} onPress={closeForm}>
              <Text style={styles.cancelTxt}>Cancelar</Text>
            </PressScale>
          </View>
          <View style={{ flex: 1.4 }}>
            <PressScale
              style={[styles.applyBtn, busy && { opacity: 0.6 }]}
              onPress={() => void submitReview()}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.applyTxt}>{mine ? 'Salvar' : 'Publicar avaliação'}</Text>
              )}
            </PressScale>
          </View>
        </View>
        {mine ? (
          <Pressable onPress={confirmDeleteReview} style={{ marginTop: 18 }} hitSlop={6}>
            <Text style={styles.deleteTxt}>Apagar minha avaliação</Text>
          </Pressable>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 21, fontWeight: '700', color: C.ink },
  subtitle: { color: C.mut, fontSize: 14.5, lineHeight: 20, marginTop: 6 },
  emptyCard: {
    alignItems: 'center', backgroundColor: C.creamCard, borderWidth: 1,
    borderColor: C.lineL, borderRadius: 22, paddingVertical: 26,
    paddingHorizontal: 20, marginTop: 16, gap: 10,
  },
  emptyTitle: { fontSize: 19, fontWeight: '700', color: C.ink },
  emptyTxt: { color: C.mut, fontSize: 15, textAlign: 'center', lineHeight: 21 },
  clearFilterBtn: {
    marginTop: 6, borderWidth: 1.5, borderColor: C.green, borderRadius: 20,
    paddingHorizontal: 22, paddingVertical: 9,
  },
  clearFilterTxt: { color: C.green, fontWeight: '700', fontSize: 14.5 },
  summary: { flexDirection: 'row', gap: 20, marginTop: 16, alignItems: 'center' },
  avg: { fontSize: 52, fontWeight: '800', color: C.ink },
  count: { color: C.mut, fontSize: 13, marginTop: 4 },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  distLabel: { color: C.mut, fontSize: 13, width: 12, textAlign: 'right' },
  distTrack: { flex: 1, height: 9, borderRadius: 5, backgroundColor: '#eeece4', overflow: 'hidden' },
  distFill: { height: '100%', backgroundColor: C.gold, borderRadius: 5 },
  distCount: { color: C.mut, fontSize: 13, width: 26 },
  carousel: { marginHorizontal: -20, marginTop: 18 },
  carouselContent: {
    gap: 12, paddingHorizontal: 20, paddingVertical: 4, alignItems: 'stretch',
  },
  card: {
    backgroundColor: C.creamCard, borderWidth: 1, borderColor: C.lineL,
    borderRadius: 22, padding: 16, minHeight: 218,
  },
  seeAllCard: {
    width: 156, borderRadius: 22, borderWidth: 1, borderColor: C.lineL,
    backgroundColor: C.greenSoft, alignItems: 'center', justifyContent: 'center',
    gap: 12, padding: 16, minHeight: 218, flex: 1,
  },
  seeAllTxt: {
    color: C.dgreen, fontWeight: '700', fontSize: 15.5, textAlign: 'center', lineHeight: 21,
  },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dotsBtn: {
    width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
  },
  starsDateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' },
  relBadge: {
    backgroundColor: C.lgold, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2,
  },
  relBadgeTxt: { color: '#8a5a00', fontSize: 11.5, fontWeight: '700' },
  rName: { color: C.ink, fontWeight: '600', fontSize: 15 },
  rDate: { color: C.mut, fontSize: 12.5, fontWeight: '400' },
  rText: { color: '#333833', fontSize: 15, lineHeight: 21, marginTop: 10 },
  usefulRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 10, marginTop: 14, flexWrap: 'wrap',
  },
  usefulQ: { color: C.mut, fontSize: 13.5, flexShrink: 1 },
  thumbBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 6, paddingVertical: 4,
  },
  thumbCount: { color: C.ink, fontSize: 13.5, fontWeight: '700' },
  helpfulCount: { color: C.mut, fontSize: 13, marginTop: 12 },
  menuCard: {
    backgroundColor: C.white, borderWidth: 1, borderColor: C.lineL, borderRadius: 16,
    paddingVertical: 6, marginTop: 10,
  },
  menuItem: { paddingHorizontal: 16, paddingVertical: 11 },
  menuTxt: { color: C.ink, fontSize: 14.5, fontWeight: '600' },
  replyLink: { color: C.green, fontWeight: '600', fontSize: 14, marginTop: 10 },
  reply: { flexDirection: 'row', gap: 10, marginTop: 14, marginLeft: 22 },
  replyBox: { marginTop: 14, marginLeft: 22 },
  input: {
    backgroundColor: C.cream, borderWidth: 1, borderColor: C.lineL, borderRadius: 14,
    padding: 12, minHeight: 64, fontSize: 15, color: C.ink, textAlignVertical: 'top',
  },
  replyActions: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  charCount: { color: C.mut, fontSize: 12, marginTop: 6 },
  sendBtn: {
    backgroundColor: C.green, borderRadius: 18, paddingHorizontal: 18,
    paddingVertical: 8, marginTop: 6,
  },
  sendTxt: { color: '#fff', fontWeight: '700' },
  rateBtn: {
    marginTop: 20, height: 50, borderRadius: 25, borderWidth: 1.5, borderColor: C.green,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30,
  },
  rateBtnTxt: { color: C.green, fontWeight: '700', fontSize: 15.5 },
  fullRoot: {
    flex: 1, backgroundColor: C.white, elevation: 12,
    shadowColor: '#063d2e', shadowOpacity: 0.3, shadowRadius: 24,
    shadowOffset: { width: -6, height: 0 },
  },
  fullContent: { paddingHorizontal: 20, paddingTop: 48, paddingBottom: 48 },
  fullHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  fullName: { color: C.ink, fontSize: 19, fontWeight: '700' },
  fullSub: { color: C.mut, fontSize: 14, marginTop: 2 },
  chipsScroll: { marginHorizontal: -20, marginTop: 20 },
  chipsContent: { gap: 8, paddingHorizontal: 20, paddingVertical: 2 },
  chip: {
    borderWidth: 1, borderColor: C.lineL, borderRadius: 18,
    paddingHorizontal: 16, paddingVertical: 9, backgroundColor: C.cream,
  },
  chipOn: { backgroundColor: C.green, borderColor: C.green },
  chipTxt: { fontSize: 14, fontWeight: '600', color: C.ink },
  sortRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: 20, marginBottom: 4,
  },
  filterActive: { color: C.ink, fontSize: 16, fontWeight: '700' },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  sortTxt: { color: C.mut, fontSize: 14.5, fontWeight: '600' },
  sortCard: {
    backgroundColor: C.creamCard, borderWidth: 1, borderColor: C.lineL,
    borderRadius: 16, paddingVertical: 6, marginTop: 8,
  },
  fullItem: { borderTopWidth: 1, borderTopColor: C.lineL, paddingVertical: 18, marginTop: 8 },
  formHead: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 },
  formAppName: { color: C.ink, fontSize: 18, fontWeight: '700' },
  formAppSub: { color: C.mut, fontSize: 13.5, marginTop: 2 },
  ratingPill: {
    backgroundColor: C.lgold, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 7,
  },
  ratingPillTxt: { color: '#8a5a00', fontWeight: '800', fontSize: 14 },
  formInput: {
    backgroundColor: C.cream, borderWidth: 1, borderColor: C.lineL, borderRadius: 16,
    padding: 14, minHeight: 104, fontSize: 15.5, color: C.ink, textAlignVertical: 'top',
  },
  charCountDark: { color: C.mut, fontSize: 12.5, marginTop: 8, textAlign: 'right' },
  formActions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  cancelBtn: {
    height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: C.lineL,
    alignItems: 'center', justifyContent: 'center', backgroundColor: C.white,
  },
  cancelTxt: { color: C.mut, fontWeight: '700', fontSize: 15.5 },
  applyBtn: {
    height: 52, borderRadius: 26, backgroundColor: C.green,
    alignItems: 'center', justifyContent: 'center',
  },
  applyTxt: { color: '#fff', fontWeight: '700', fontSize: 16 },
  deleteTxt: { color: C.danger, fontWeight: '700', fontSize: 15, textAlign: 'center' },
});
