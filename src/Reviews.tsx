// Notas e avaliações + comentários com respostas e votos (mesmos dados do
// site). Uma avaliação por perfil em cada aplicativo, editável.
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import {
  deleteReply, deleteReview, friendlyApiError, postReply, postReview, postVote,
} from './api';
import { Avatar, Sheet, Stars } from './components';
import type { CloudUser } from './firebase';
import { C } from './theme';
import type { AppStats, CatalogApp, Review } from './types';
import { fmtDate } from './utils';

type Filter = 'all' | 'positive' | 'negative' | 1 | 2 | 3 | 4 | 5;
type Sort = 'relevant' | 'recent' | 'oldest';

export function Reviews({
  app, stats, user, onRequireLogin, reload,
}: {
  app: CatalogApp;
  stats: AppStats | null;
  user: CloudUser | null;
  onRequireLogin: () => void;
  reload: () => Promise<void>;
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

  function openForm() {
    if (!user) return onRequireLogin();
    setFormStars(mine?.stars ?? 5);
    setFormText(mine?.text ?? '');
    setFormOpen(true);
  }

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
      <View style={styles.headRow}>
        <Text style={styles.title}>Notas e avaliações</Text>
        <Pressable onPress={() => setFiltersOpen(true)} hitSlop={8}>
          <Text style={styles.filterLink}>Filtrar · {filterLabel}</Text>
        </Pressable>
      </View>

      {!stats ? (
        <ActivityIndicator color={C.mint} style={{ marginVertical: 18 }} />
      ) : stats.ratingCount === 0 ? (
        <View style={styles.empty}>
          <Stars value={0} size={30} />
          <Text style={styles.emptyTxt}>Ainda sem avaliações. Seja o primeiro a avaliar.</Text>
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

      <Pressable style={styles.rateBtn} onPress={openForm}>
        <Text style={styles.rateBtnTxt}>{mine ? 'Editar sua avaliação' : 'Avaliar este aplicativo'}</Text>
      </Pressable>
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
            <Pressable onPress={() => setExpanded((x) => ({ ...x, [r.id]: !x[r.id] }))} hitSlop={6}>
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
                        <Text style={[styles.replyLink, { color: '#ff9d94' }]}>Apagar</Text>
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
                placeholderTextColor={C.mutD}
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
            <Pressable
              key={String(f)}
              style={[styles.chip, filter === f && styles.chipOn]}
              onPress={() => setFilter(f)}
            >
              <Text style={[styles.chipTxt, filter === f && { color: '#fff' }]}>
                {f === 'all' ? 'Todos' : f === 'positive' ? 'Positivos' : f === 'negative' ? 'Negativos' : `${f} ★`}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.sheetLabel}>Ordenar por</Text>
        <View style={styles.chips}>
          {(['relevant', 'recent', 'oldest'] as Sort[]).map((s) => (
            <Pressable
              key={s}
              style={[styles.chip, sort === s && styles.chipOn]}
              onPress={() => setSort(s)}
            >
              <Text style={[styles.chipTxt, sort === s && { color: '#fff' }]}>
                {s === 'relevant' ? 'Mais relevantes' : s === 'recent' ? 'Mais recentes' : 'Mais antigos'}
              </Text>
            </Pressable>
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
  title: { fontSize: 20, fontWeight: '700', color: '#fff' },
  filterLink: { color: C.mint, fontWeight: '600', fontSize: 14 },
  empty: { alignItems: 'center', paddingVertical: 18, gap: 10 },
  emptyTxt: { color: C.mutD, fontSize: 15, textAlign: 'center', paddingVertical: 10 },
  summary: { flexDirection: 'row', gap: 20, marginTop: 16, alignItems: 'center' },
  avg: { fontSize: 52, fontWeight: '800', color: '#fff' },
  count: { color: C.mutD, fontSize: 13, marginTop: 4 },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  distLabel: { color: C.mutD, fontSize: 13, width: 12, textAlign: 'right' },
  distTrack: { flex: 1, height: 9, borderRadius: 5, backgroundColor: C.surf, overflow: 'hidden' },
  distFill: { height: '100%', backgroundColor: C.gold, borderRadius: 5 },
  distCount: { color: C.mutD, fontSize: 13, width: 26 },
  rateBtn: {
    marginTop: 18, height: 48, borderRadius: 24, borderWidth: 1.5, borderColor: C.mint,
    alignItems: 'center', justifyContent: 'center',
  },
  rateBtnTxt: { color: C.mint, fontWeight: '700', fontSize: 15.5 },
  mineHint: { color: C.mutD, fontSize: 13.5, marginTop: 10 },
  review: { borderTopWidth: 1, borderTopColor: C.lineD, paddingVertical: 16 },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rName: { color: '#fff', fontWeight: '600', fontSize: 15 },
  rDate: { color: C.mutD, fontSize: 12.5, fontWeight: '400' },
  rText: { color: '#e3e3e0', fontSize: 15, lineHeight: 21, marginTop: 8 },
  voteRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' },
  voteQ: { color: C.mutD, fontSize: 13.5 },
  voteBtn: {
    borderWidth: 1, borderColor: C.lineD, borderRadius: 16,
    paddingHorizontal: 14, paddingVertical: 6,
  },
  voteOn: { backgroundColor: C.green, borderColor: C.green },
  voteTxt: { color: '#e3e3e0', fontSize: 13.5, fontWeight: '600' },
  replyLink: { color: C.mint, fontWeight: '600', fontSize: 14, marginTop: 10 },
  reply: { flexDirection: 'row', gap: 10, marginTop: 14, marginLeft: 26 },
  replyBox: { marginTop: 14, marginLeft: 26 },
  input: {
    backgroundColor: C.surf, borderRadius: 14, color: '#fff', padding: 12,
    minHeight: 64, fontSize: 15, textAlignVertical: 'top',
  },
  charCount: { color: C.mutD, fontSize: 12, marginTop: 6 },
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
