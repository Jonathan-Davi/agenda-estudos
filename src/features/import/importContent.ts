import { newId } from "@/db/schema";
import { store, type WriteOp } from "@/db/store";
import type { Flashcard, Subject, Topic, Track } from "@/db/types";
import { SUBJECT_COLORS, TRACK_COLORS } from "@/lib/colors";
import { toISODate } from "@/lib/dates";
import { normalize, type ParsedContent } from "./contentFile";

export interface ImportSummary {
  newTracks: number;
  newSubjects: number;
  /** Matérias que já existiam e vão receber conteúdo novo. */
  existingSubjects: number;
  newTopics: number;
  newCards: number;
  /** Tópicos e cartões que já existiam (mesmo nome/pergunta) e foram pulados. */
  skipped: number;
}

/**
 * Acrescenta o conteúdo do arquivo ao banco. Trilha, matéria e tópico com o mesmo nome dos existentes
 * (sem diferença de maiúsculas e acentos) são reaproveitados; cartão com a mesma pergunta na matéria é pulado.
 * Com `dryRun`, só calcula o resumo para mostrar antes de confirmar. Grava tudo num só `write`; com `dryRun` nunca grava.
 */
export async function importContent(
  content: ParsedContent,
  { dryRun = false } = {},
): Promise<ImportSummary> {
  {
    const summary: ImportSummary = {
      newTracks: 0,
      newSubjects: 0,
      existingSubjects: 0,
      newTopics: 0,
      newCards: 0,
      skipped: 0,
    };
    const now = new Date();
    const tracks = await store().list<Track>("tracks");
    const subjects = await store().list<Subject>("subjects");

    const add = {
      tracks: [] as Track[],
      subjects: [] as Subject[],
      topics: [] as Topic[],
      cards: [] as Flashcard[],
    };

    for (const t of content.tracks) {
      let track = tracks.find((x) => normalize(x.name) === normalize(t.name));
      if (!track) {
        track = {
          id: newId(),
          name: t.name,
          type: t.type,
          color: TRACK_COLORS[t.type],
        };
        tracks.push(track);
        add.tracks.push(track);
        summary.newTracks++;
      }

      for (const s of t.subjects) {
        const inTrack = subjects.filter((x) => x.trackId === track.id);
        let subject = inTrack.find(
          (x) => normalize(x.name) === normalize(s.name),
        );
        let topics: Topic[] = [];
        let cards: Flashcard[] = [];
        if (subject) {
          summary.existingSubjects++;
          topics = await store().list<Topic>("topics", [
            ["subjectId", "==", subject.id],
          ]);
          cards = await store().list<Flashcard>("flashcards", [
            ["subjectId", "==", subject.id],
          ]);
        } else {
          // Cor: a primeira da paleta que ainda não está em uso na trilha.
          const used = new Set(inTrack.map((x) => x.color));
          const color =
            s.color ??
            SUBJECT_COLORS.find((c) => !used.has(c)) ??
            SUBJECT_COLORS[inTrack.length % SUBJECT_COLORS.length];
          subject = {
            id: newId(),
            trackId: track.id,
            name: s.name,
            color,
            weeklyGoalMinutes: s.weeklyGoalMinutes ?? 0,
            archived: false,
          };
          subjects.push(subject);
          add.subjects.push(subject);
          summary.newSubjects++;
        }

        let order = topics.reduce((max, x) => Math.max(max, x.order), -1) + 1;
        for (const title of s.topics) {
          if (topics.some((x) => normalize(x.title) === normalize(title))) {
            summary.skipped++;
            continue;
          }
          const topic: Topic = {
            id: newId(),
            subjectId: subject.id,
            title,
            status: "todo",
            order: order++,
          };
          topics.push(topic);
          add.topics.push(topic);
          summary.newTopics++;
        }

        for (const c of s.cards) {
          if (cards.some((x) => normalize(x.front) === normalize(c.front))) {
            summary.skipped++;
            continue;
          }
          const topicId = c.topic
            ? topics.find((x) => normalize(x.title) === normalize(c.topic!))?.id
            : undefined;
          const card: Flashcard = {
            id: newId(),
            subjectId: subject.id,
            topicId,
            front: c.front,
            back: c.back,
            createdAt: now.toISOString(),
            dueDate: toISODate(now),
            intervalDays: 0,
            ease: 2.5,
            reps: 0,
            lapses: 0,
          };
          cards.push(card);
          add.cards.push(card);
          summary.newCards++;
        }
      }
    }

    if (!dryRun) {
      const ops: WriteOp[] = [];
      const set = (
        table: "tracks" | "subjects" | "topics" | "flashcards",
        rows: { id: string }[],
      ) =>
        rows.forEach((value) =>
          ops.push({
            type: "set",
            table,
            value: value as { id: string } & Record<string, unknown>,
          }),
        );
      set("tracks", add.tracks);
      set("subjects", add.subjects);
      set("topics", add.topics);
      set("flashcards", add.cards);
      if (ops.length) store().write(ops);
    }
    return summary;
  }
}
