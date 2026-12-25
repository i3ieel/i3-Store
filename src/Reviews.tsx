// Notas e avaliações + comentários com respostas e votos (mesmos dados do
// site). Uma avaliação por perfil em cada aplicativo, editável.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import {
  deleteReply, deleteReview, friendlyApiError, postReply, postReview, postVote,
} from './api';
import { Avatar, CircleArrow, PressScale, Sheet, Stars, animateLayout } from './components';
import type { CloudUser } from './firebase';
import { C } from './theme';
import type { AppStats, CatalogApp, Review } from './types';
import { fmtDate } from './utils';

type Filter = 'all' | 'positive' | 'negative' | 1 | 2 | 3 | 4 | 5;
type Sort = 'relevant' | 'recent' | 'oldest';

export function Reviews({
  app, stats, user, onRequireLogin, reload, formRequest,
}: {
  app: CatalogApp;
  stats: AppStats | null;
  user: CloudUser | null;
  onRequireLogin: () => void;
  reload: () => Promise<void>;
  /** Pedido vindo das estrelas/"Escreva uma resenha" do topo da página. */
  formRequest?: { stars: number | null; nonce: number } | null;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('relevant');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formStars, setFormStars] = useState(5);
  const [formText, setFormText] = useState('');
  const [busy, setBusy] = useState(false);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [editReplyId, setEditReplyId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const reviews = stats?.reviews ?? [];
  const mine = reviews.find((r) => r.mine) ?? null;
  const dist = useMemo(() => {
    const d = [0, 0, 0, 0, 0];
    for (const r of reviews) if (r.stars >= 1 && r.stars <= 5) d[r.stars - 1]++;
    return d;
  }, [reviews]);

  const visible = useMemo(() => {
    let list = [...reviews];
    if (filter === 'positive') list = list.filter((r) => r.stars >= 4);
    else if (filter === 'negative') list = list.filter((r) => r.stars <= 2);
    else if (typeof filter === 'number') list = list.filter((r) => r.stars === filter);
    if (sort === 'recent') list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else if (sort === 'oldest') list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    else
      list.sort(
        (a, b) =>
          b.helpfulUp - b.helpfulDown - (a.helpfulUp - a.helpfulDown) ||
          b.createdAt.localeCompare(a.createdAt),
      );
    return list;
  }, [reviews, filter, sort]);

  function openForm(presetStars?: number | null) {
    if (!user) return onRequireLogin();
    setFormStars(presetStars ?? mine?.stars ?? 5);
    setFormText(mine?.text ?? '');
    setFormOpen(true);
  }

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
      setFormOpen(false);
      await reload();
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
            setFormOpen(false);
            await reload();
          } catch (e) {
            Alert.alert('Avaliação', friendlyApiError(e));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  async function vote(r: Review, v: 'up' | 'down') {
    if (!user) return onRequireLogin();
    try {
      await postVote(app.id, r.id, r.myVote === v ? null : v);
      await reload();
    } catch (e) {
      Alert.alert('Voto', friendlyApiError(e));
    }
  }

  async function submitReply(r: Review) {
    const text = replyText.trim().slice(0, 500);
    if (!text) return;
    setBusy(true);
    try {
      await postReply(app.id, r.id, text, editReplyId ?? undefined);
      setReplyTo(null);
      setReplyText('');
      setEditReplyId(null);
      setExpanded((x) => ({ ...x, [r.id]: true }));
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

  const filterLabel =
    filter === 'all' ? 'Todos'
    : filter === 'positive' ? 'Positivos'
    : filter === 'negative' ? 'Negativos'
    : `${filter} estrela${filter > 1 ? 's' : ''}`;
  const sortLabel = sort === 'relevant' ? 'Mais relevantes' : sort === 'recent' ? 'Mais recentes' : 'Mais antigos';

  return (
    <View>
      <Pressable
        style={styles.headRow}
        onPress={() => setFiltersOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Filtrar avaliações"
      >
        <Text style={styles.title}>Notas e avaliações</Text>
        <CircleArrow />
      </Pressable>
      <Text style={styles.subtitle}>
        As avaliações são de quem baixou pela i3-Store e pelo site.
      </Text>
      {stats && stats.ratingCount > 0 ? (
        <Pressable onPress={() => setFiltersOpen(true)} hitSlop={8}>
          <Text style={styles.filterLink}>
            Filtrar · {filterLabel} · {sortLabel}
          </Text>
        </Pressable>
      ) : null}

      {!stats ? (
        <ActivityIndicator color={C.green} style={{ marginVertical: 18 }} />
      ) : stats.ratingCount === 0 ? (
        <View style={styles.emptyCard}>
          <Stars value={0} size={34} />
          <Text style={styles.emptyTitle}>Ainda sem avaliações</Text>
          <Text style={styles.emptyTxt}>
            Seja o primeiro a avaliar o {app.name}.
          </Text>
        </View>
      ) : (
        <View style={styles.summary}>
          <View style={{ alignItems: 'center', minWidth: 92 }}>
            <Text style={styles.avg}>{stats.ratingAvg.toFixed(1).replace('.', ',')}</Text>
            <Stars value={stats.ratingAvg} size={16} />
            <Text style={styles.count}>
              {stats.ratingCount} avaliaç{stats.ratingCount === 1 ? 'ão' : 'ões'}
            </Text>
          </View>
          <View style={{ flex: 1, gap: 5 }}>
            {[5, 4, 3, 2, 1].map((n) => {
              const c = dist[n - 1];
              const pct = stats.ratingCount ? (c / stats.ratingCount) * 100 : 0;
              return (
                <View key={n} style={styles.distRow}>
                  <Text style={styles.distLabel}>{n}</Text>
                  <View style={styles.distTrack}>
                    <View style={[styles.distFill, { width: `${pct}%` }]} />
                  </View>
                  <Text style={styles.distCount}>{c}</Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      <View style={{ alignItems: 'center' }}>
        <PressScale style={styles.rateBtn} onPress={() => openForm()}>
          <Text style={styles.rateBtnTxt}>{mine ? 'Editar sua avaliação' : 'Avaliar este aplicativo'}</Text>
        </PressScale>
      </View>
      {mine ? (
        <Text style={styles.mineHint}>
          Sua avaliação: {mine.stars} estrela{mine.stars > 1 ? 's' : ''}
          {mine.text ? ` — “${mine.text}”` : ''}
        </Text>
      ) : null}

      {stats && visible.length === 0 && stats.ratingCount > 0 ? (
        <Text style={styles.emptyTxt}>Nenhuma avaliação com esse filtro.</Text>
      ) : null}

      {visible.map((r) => (
        <View key={r.id} style={styles.review}>
          <View style={styles.reviewHead}>
            <Avatar name={r.name} photo={r.photo} size={38} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rName}>{r.name}{r.mine ? ' (você)' : ''}</Text>
              <Text style={styles.rDate}>
                {fmtDate(r.createdAt)}{r.edited ? ' · editado' : ''}
              </Text>
            </View>
            <Stars value={r.stars} size={15} />
          </View>
          {r.text ? <Text style={styles.rText}>{r.text}</Text> : null}

          <View style={styles.voteRow}>
            <Text style={styles.voteQ}>Você achou útil?</Text>
            <Pressable
              style={[styles.voteBtn, r.myVote === 'up' && styles.voteOn]}
              onPress={() => void vote(r, 'up')}
            >
              <Text style={[styles.voteTxt, r.myVote === 'up' && { color: '#fff' }]}>Sim · {r.helpfulUp}</Text>
            </Pressable>
            <Pressable
              style={[styles.voteBtn, r.myVote === 'down' && styles.voteOn]}
              onPress={() => void vote(r, 'down')}
            >
              <Text style={[styles.voteTxt, r.myVote === 'down' && { color: '#fff' }]}>Não · {r.helpfulDown}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                if (!user) return onRequireLogin();
                animateLayout();
                setReplyTo(replyTo === r.id ? null : r.id);
                setEditReplyId(null);
                setReplyText('');
              }}
              hitSlop={6}
            >
              <Text style={styles.replyLink}>Responder</Text>
            </Pressable>
          </View>

          {r.replies.length > 0 ? (
            <Pressable onPress={() => { animateLayout(); setExpanded((x) => ({ ...x, [r.id]: !x[r.id] })); }} hitSlop={6}>
              <Text style={styles.replyLink}>
                {expanded[r.id] ? 'Ocultar' : 'Ver'} {r.replies.length} resposta{r.replies.length > 1 ? 's' : ''}
              </Text>
            </Pressable>
          ) : null}

          {expanded[r.id] &&
            r.replies.map((rp) => (
              <View key={rp.id} style={styles.reply}>
                <Avatar name={rp.name} photo={rp.photo} size={30} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rName}>
                    {rp.name}{rp.mine ? ' (você)' : ''}{' '}
                    <Text style={styles.rDate}>{fmtDate(rp.createdAt)}{rp.edited ? ' · editado' : ''}</Text>
                  </Text>
                  <Text style={styles.rText}>{rp.text}</Text>
                  {rp.mine ? (
                    <View style={{ flexDirection: 'row', gap: 18, marginTop: 4 }}>
                      <Pressable
                        onPress={() => {
                          setReplyTo(r.id);
                          setEditReplyId(rp.id);
                          setReplyText(rp.text);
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

          {replyTo === r.id ? (
            <View style={styles.replyBox}>
              <TextInput
                value={replyText}
                onChangeText={(t) => setReplyText(t.slice(0, 500))}
                placeholder={editReplyId ? 'Editar seu comentário…' : 'Escreva uma resposta…'}
                placeholderTextColor={C.mut}
                multiline
                style={styles.input}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.charCount}>{replyText.length}/500</Text>
                <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
                  <Pressable onPress={() => { setReplyTo(null); setEditReplyId(null); }} hitSlop={6}>
                    <Text style={styles.replyLink}>Cancelar</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.sendBtn, (!replyText.trim() || busy) && { opacity: 0.5 }]}
                    onPress={() => void submitReply(r)}
                  >
                    <Text style={styles.sendTxt}>{editReplyId ? 'Salvar' : 'Enviar'}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}
        </View>
      ))}

      {/* Filtros e ordenação */}
      <Sheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filtrar avaliações">
        <Text style={styles.sheetLabel}>Mostrar</Text>
        <View style={styles.chips}>
          {(['all', 'positive', 'negative', 5, 4, 3, 2, 1] as Filter[]).map((f) => (
            <PressScale
              key={String(f)}
              style={[styles.chip, filter === f && styles.chipOn]}
              onPress={() => setFilter(f)}
            >
              <Text style={[styles.chipTxt, filter === f && { color: '#fff' }]}>
                {f === 'all' ? 'Todos' : f === 'positive' ? 'Positivos' : f === 'negative' ? 'Negativos' : `${f} ★`}
              </Text>
            </PressScale>
          ))}
        </View>
        <Text style={styles.sheetLabel}>Ordenar por</Text>
        <View style={styles.chips}>
          {(['relevant', 'recent', 'oldest'] as Sort[]).map((s) => (
            <PressScale
              key={s}
              style={[styles.chip, sort === s && styles.chipOn]}
              onPress={() => setSort(s)}
            >
              <Text style={[styles.chipTxt, sort === s && { color: '#fff' }]}>
                {s === 'relevant' ? 'Mais relevantes' : s === 'recent' ? 'Mais recentes' : 'Mais antigos'}
              </Text>
            </PressScale>
          ))}
        </View>
        <Text style={styles.sheetHint}>Agora: {filterLabel} · {sortLabel}</Text>
        <Pressable style={styles.applyBtn} onPress={() => setFiltersOpen(false)}>
          <Text style={styles.applyTxt}>Aplicar</Text>
        </Pressable>
      </Sheet>

      {/* Formulário de avaliação */}
      <Sheet
        visible={formOpen}
        onClose={() => setFormOpen(false)}
        title={mine ? 'Sua avaliação' : `Avaliar ${app.name}`}
      >
        <View style={{ alignItems: 'center', paddingVertical: 8 }}>
          <Stars value={formStars} size={42} onPick={setFormStars} />
          <Text style={styles.sheetHint}>
            {['', 'Muito ruim', 'Ruim', 'Mais ou menos', 'Bom', 'Ótimo'][formStars]}
          </Text>
        </View>
        <TextInput
          value={formText}
          onChangeText={(t) => setFormText(t.slice(0, 500))}
          placeholder="Conte como foi usar (opcional)…"
          placeholderTextColor={C.mut}
          multiline
          style={styles.formInput}
        />
        <Text style={styles.charCountDark}>{formText.length}/500 · uma avaliação por perfil, dá para editar depois</Text>
        <Pressable
          style={[styles.applyBtn, busy && { opacity: 0.6 }]}
          onPress={() => void submitReview()}
        >
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.applyTxt}>{mine ? 'Salvar' : 'Publicar avaliação'}</Text>}
        </Pressable>
        {mine ? (
          <Pressable onPress={confirmDeleteReview} style={{ marginTop: 16 }}>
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
  filterLink: { color: C.green, fontWeight: '600', fontSize: 14, marginTop: 10 },
  emptyCard: {
    alignItems: 'center', backgroundColor: C.creamCard, borderWidth: 1,
    borderColor: C.lineL, borderRadius: 22, paddingVertical: 26,
    paddingHorizontal: 20, marginTop: 16, gap: 10,
  },
  emptyTitle: { fontSize: 19, fontWeight: '700', color: C.ink },
  emptyTxt: { color: C.mut, fontSize: 15, textAlign: 'center', lineHeight: 21, paddingVertical: 6 },
  summary: { flexDirection: 'row', gap: 20, marginTop: 16, alignItems: 'center' },
  avg: { fontSize: 52, fontWeight: '800', color: C.ink },
  count: { color: C.mut, fontSize: 13, marginTop: 4 },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  distLabel: { color: C.mut, fontSize: 13, width: 12, textAlign: 'right' },
  distTrack: { flex: 1, height: 9, borderRadius: 5, backgroundColor: '#eeece4', overflow: 'hidden' },
  distFill: { height: '100%', backgroundColor: C.gold, borderRadius: 5 },
  distCount: { color: C.mut, fontSize: 13, width: 26 },
  rateBtn: {
    marginTop: 20, height: 50, borderRadius: 25, borderWidth: 1.5, borderColor: C.green,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30,
  },
  rateBtnTxt: { color: C.green, fontWeight: '700', fontSize: 15.5 },
  mineHint: { color: C.mut, fontSize: 13.5, marginTop: 10, textAlign: 'center' },
  review: { borderTopWidth: 1, borderTopColor: C.lineL, paddingVertical: 16, marginTop: 6 },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rName: { color: C.ink, fontWeight: '600', fontSize: 15 },
  rDate: { color: C.mut, fontSize: 12.5, fontWeight: '400' },
  rText: { color: '#333833', fontSize: 15, lineHeight: 21, marginTop: 8 },
  voteRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' },
  voteQ: { color: C.mut, fontSize: 13.5 },
  voteBtn: {
    borderWidth: 1, borderColor: C.lineL, borderRadius: 16,
    paddingHorizontal: 14, paddingVertical: 6, backgroundColor: C.white,
  },
  voteOn: { backgroundColor: C.green, borderColor: C.green },
  voteTxt: { color: C.ink, fontSize: 13.5, fontWeight: '600' },
  replyLink: { color: C.green, fontWeight: '600', fontSize: 14, marginTop: 10 },
  reply: { flexDirection: 'row', gap: 10, marginTop: 14, marginLeft: 26 },
  replyBox: { marginTop: 14, marginLeft: 26 },
  input: {
    backgroundColor: C.cream, borderWidth: 1, borderColor: C.lineL, borderRadius: 14,
    padding: 12, minHeight: 64, fontSize: 15, color: C.ink, textAlignVertical: 'top',
  },
  charCount: { color: C.mut, fontSize: 12, marginTop: 6 },
  sendBtn: { backgroundColor: C.green, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 8, marginTop: 6 },
  sendTxt: { color: '#fff', fontWeight: '700' },
  sheetLabel: { fontSize: 15, fontWeight: '700', color: C.ink, marginTop: 10, marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1, borderColor: C.lineL, borderRadius: 18,
    paddingHorizontal: 16, paddingVertical: 8, backgroundColor: C.cream,
  },
  chipOn: { backgroundColor: C.green, borderColor: C.green },
  chipTxt: { fontSize: 14, fontWeight: '600', color: C.ink },
  sheetHint: { color: C.mut, fontSize: 13.5, marginTop: 14 },
  applyBtn: {
    marginTop: 20, height: 50, borderRadius: 25, backgroundColor: C.green,
    alignItems: 'center', justifyContent: 'center',
  },
  applyTxt: { color: '#fff', fontWeight: '700', fontSize: 16 },
  formInput: {
    backgroundColor: C.cream, borderWidth: 1, borderColor: C.lineL, borderRadius: 14,
    padding: 14, minHeight: 96, fontSize: 15.5, color: C.ink, textAlignVertical: 'top',
  },
  charCountDark: { color: C.mut, fontSize: 12.5, marginTop: 8 },
  deleteTxt: { color: C.danger, fontWeight: '700', fontSize: 15, textAlign: 'center' },
});
