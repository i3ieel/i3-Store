export function fmtMB(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(mb >= 100 ? 0 : 1).replace('.', ',')} MB`;
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return (
    d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
    ' às ' +
    d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  );
}

/** Compara versões "1.5.0" x "1.10.2". Retorna >0 se a > b. */
export function cmpVersion(a: string, b: string): number {
  // Com sufixo beta: 0.1.0-beta.2 > 0.1.0-beta.1 e a estável
  // 0.1.0 > 0.1.0-beta.9 (estável vence o beta do mesmo número).
  const parse = (v: string) => {
    const [core, pre] = v.replace(/^v/i, '').split('-', 2);
    return {
      core: core.split('.').map((x) => parseInt(x, 10) || 0),
      pre: pre ? pre.split('.').map((x) => parseInt(x, 10) || 0) : null,
    };
  };
  const pa = parse(a);
  const pb = parse(b);
  const n = Math.max(pa.core.length, pb.core.length);
  for (let i = 0; i < n; i++) {
    const d = (pa.core[i] ?? 0) - (pb.core[i] ?? 0);
    if (d !== 0) return d;
  }
  if (!pa.pre && pb.pre) return 1;
  if (pa.pre && !pb.pre) return -1;
  if (!pa.pre || !pb.pre) return 0;
  const m = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < m; i++) {
    const d = (pa.pre[i] ?? 0) - (pb.pre[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export const norm = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Limpa marcação Markdown simples de uma linha (negrito, links, código). */
function cleanMd(s: string): string {
  return s
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .trim();
}

export interface NoteBlock {
  type: 'heading' | 'bullet' | 'text';
  text: string;
}

/**
 * Novidades da release (Markdown do GitHub) em tópicos limpos:
 * "## Adicionado" vira subtítulo, "- item" vira tópico com ponto,
 * nunca aparece marcação crua na tela.
 */
export function parseReleaseNotes(notes: string | null | undefined): NoteBlock[] {
  if (!notes?.trim()) return [];
  const blocks: NoteBlock[] = [];
  for (const raw of notes.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^[-*_]{3,}$/.test(line)) continue;
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      const text = cleanMd(heading[1]);
      if (text) blocks.push({ type: 'heading', text });
      continue;
    }
    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      const text = cleanMd(bullet[1]);
      if (text) blocks.push({ type: 'bullet', text });
      continue;
    }
    const text = cleanMd(line.replace(/^>\s*/, ''));
    if (text) blocks.push({ type: 'text', text });
  }
  return blocks;
}

/** Resumo curto das novidades: primeiro tópico/parágrafo real das notas. */
export function releaseSummary(notes: string | null | undefined): string | null {
  const blocks = parseReleaseNotes(notes);
  const first = blocks.find((b) => b.type !== 'heading');
  return first ? first.text : null;
}

/** Data curta dos comentários: 25/12/2026. */
export function fmtDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/**
 * Selo relativo do comentário (Hoje/Ontem/Anteontem/Há X dias), por dia
 * do calendário local. Depois de 30 dias não mostra selo (null) — a data
 * completa continua ao lado.
 */
export function relativeDayLabel(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
  if (days <= 0) return 'Hoje';
  if (days === 1) return 'Ontem';
  if (days === 2) return 'Anteontem';
  if (days <= 30) return `Há ${days} dias`;
  return null;
}
