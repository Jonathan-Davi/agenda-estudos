import { addDays, setHours, setMinutes, subDays } from "date-fns";
import { isoDaysFromToday, toISODate } from "@/lib/dates";
import { REVIEW_INTERVALS } from "./repos/reviews";
import { TRACK_COLORS } from "@/lib/colors";
import { store, type TableName, type WriteOp } from "./store";
import { deleteAllOps } from "./backup";
import type {
  Deadline,
  Flashcard,
  QuestionLog,
  Review,
  ScheduleBlock,
  StudySession,
  Subject,
  Topic,
  Track,
} from "./types";

/** Apaga todos os registros de todas as tabelas. */
export async function clearAllData() {
  store().write(await deleteAllOps());
}

/** Dados parecidos com os do protótipo, com datas relativas a hoje. Só funciona com a conta vazia. */
export async function seedExampleData() {
  {
    if ((await store().list("tracks")).length > 0)
      throw new Error(
        "O banco já tem dados. Apague tudo antes de carregar o exemplo.",
      );

    // Ids fixos: se a checagem acima enxergar um cache incompleto, repetir sobrescreve em vez de duplicar.
    let seq = 0;
    const newId = () => `exemplo-${++seq}`;

    const facul: Track = {
      id: newId(),
      name: "Faculdade – 5º semestre",
      type: "faculdade",
      color: TRACK_COLORS.faculdade,
    };
    const trt: Track = {
      id: newId(),
      name: "Concurso TRT",
      type: "concurso",
      color: TRACK_COLORS.concurso,
      examDate: isoDaysFromToday(87),
    };

    const subject = (
      track: Track,
      name: string,
      color: string,
      weeklyGoalMinutes: number,
    ): Subject => ({
      id: newId(),
      trackId: track.id,
      name,
      color,
      weeklyGoalMinutes,
      archived: false,
    });
    const constitucional = subject(
      trt,
      "Direito Constitucional",
      "#E07A8B",
      360,
    );
    const portugues = subject(trt, "Português", "#F2A65A", 300);
    const administrativo = subject(
      trt,
      "Direito Administrativo",
      "#D98BD9",
      300,
    );
    const raciocinio = subject(trt, "Raciocínio Lógico", "#7BC8A4", 180);
    const calculo = subject(facul, "Cálculo II", "#7FB2FF", 300);
    const bancoDados = subject(facul, "Banco de Dados", "#A58BEB", 240);

    const topics: Topic[] = [];
    const addTopics = (s: Subject, list: [string, Topic["status"]][]) =>
      list.forEach(([title, status], order) =>
        topics.push({
          id: newId(),
          subjectId: s.id,
          title,
          status,
          order,
          completedAt:
            status === "done"
              ? subDays(new Date(), list.length - order).toISOString()
              : undefined,
        }),
      );
    addTopics(constitucional, [
      ["1. Princípios fundamentais", "done"],
      ["2. Direitos e garantias fundamentais", "doing"],
      ["3. Direitos sociais", "todo"],
      ["4. Nacionalidade", "done"],
      ["5. Direitos políticos", "todo"],
      ["6. Organização do Estado", "todo"],
      ["7. Poder Judiciário", "todo"],
    ]);
    addTopics(portugues, [
      ["Ortografia e acentuação", "done"],
      ["Crase", "doing"],
      ["Regência verbal e nominal", "todo"],
      ["Concordância verbal", "todo"],
      ["Interpretação de texto", "todo"],
    ]);
    addTopics(administrativo, [
      ["Princípios da administração pública", "done"],
      ["Atos administrativos", "doing"],
      ["Licitações (Lei 14.133/2021)", "todo"],
    ]);
    addTopics(raciocinio, [
      ["Proposições e conectivos", "doing"],
      ["Tabela-verdade", "todo"],
    ]);
    addTopics(calculo, [
      ["Integração por substituição", "done"],
      ["Integração por partes", "doing"],
      ["Substituição trigonométrica", "todo"],
      ["Frações parciais", "todo"],
    ]);
    addTopics(bancoDados, [
      ["Modelo relacional", "done"],
      ["Normalização (1FN a 3FN)", "doing"],
      ["SQL: joins e subconsultas", "todo"],
    ]);

    const deadlines: Deadline[] = [
      {
        id: newId(),
        subjectId: calculo.id,
        kind: "prova",
        title: "P2 de Cálculo II",
        date: isoDaysFromToday(5),
        done: false,
      },
      {
        id: newId(),
        subjectId: bancoDados.id,
        kind: "entrega",
        title: "Trabalho de Banco de Dados",
        date: isoDaysFromToday(2),
        done: false,
      },
      {
        id: newId(),
        subjectId: portugues.id,
        kind: "simulado",
        title: "Simulado TRT nº 3",
        date: isoDaysFromToday(3),
        done: false,
      },
    ];

    const block = (
      days: number,
      s: Subject,
      start: string,
      end: string,
      topicIndex?: number,
    ): ScheduleBlock => ({
      id: newId(),
      subjectId: s.id,
      topicId:
        topicIndex === undefined
          ? undefined
          : topics.filter((t) => t.subjectId === s.id)[topicIndex]?.id,
      date: isoDaysFromToday(days),
      start,
      end,
    });
    const blocks: ScheduleBlock[] = [
      block(0, constitucional, "08:00", "09:30", 1),
      block(0, portugues, "10:00", "11:00", 1),
      block(0, calculo, "14:00", "15:30", 1),
      block(1, raciocinio, "08:00", "09:00", 0),
      block(1, bancoDados, "14:00", "16:00", 1),
      block(2, calculo, "09:00", "11:00", 2),
      block(3, portugues, "09:00", "13:00"),
      block(-1, portugues, "08:00", "09:00", 3),
      block(-1, calculo, "15:00", "16:30", 2),
    ];

    // Sessões nos últimos 6 dias (inclui hoje), para a sequência de dias estudados ter o que mostrar.
    const at = (daysAgo: number, hour: number, minute = 0) =>
      setMinutes(
        setHours(subDays(new Date(), daysAgo), hour),
        minute,
      ).toISOString();
    const session = (
      startedAt: string,
      s: Subject,
      durationMinutes: number,
      type: StudySession["type"] = "pomodoro",
    ): StudySession => ({
      id: newId(),
      subjectId: s.id,
      startedAt,
      durationMinutes,
      type,
    });
    const sessions: StudySession[] = [
      session(at(0, 8, 5), constitucional, 55),
      session(at(0, 10), portugues, 45),
      session(at(1, 8), portugues, 50),
      session(at(1, 15), calculo, 80, "livre"),
      session(at(2, 8), administrativo, 75),
      session(at(2, 14), bancoDados, 50),
      session(at(3, 9), constitucional, 100),
      session(at(4, 8), raciocinio, 50),
      session(at(4, 19), calculo, 60, "livre"),
      session(at(5, 9), portugues, 75),
    ];

    const log = (
      daysAgo: number,
      s: Subject,
      total: number,
      correct: number,
    ): QuestionLog => ({
      id: newId(),
      subjectId: s.id,
      date: isoDaysFromToday(-daysAgo),
      total,
      correct,
    });
    const questionLogs: QuestionLog[] = [
      log(0, constitucional, 40, 31),
      log(2, constitucional, 120, 86),
      log(5, constitucional, 152, 114),
      log(1, portugues, 60, 39),
      log(4, raciocinio, 30, 18),
    ];

    // Revisões dos tópicos concluídos: as antigas já feitas; as de até 2 dias atrás ficam atrasadas.
    const overdueFrom = isoDaysFromToday(-2);
    const reviews: Review[] = topics
      .filter((t) => t.completedAt)
      .flatMap((t) =>
        REVIEW_INTERVALS.map((days) => {
          const dueDate = toISODate(addDays(new Date(t.completedAt!), days));
          return {
            id: newId(),
            topicId: t.id,
            dueDate,
            doneAt:
              dueDate < overdueFrom ? `${dueDate}T20:00:00.000Z` : undefined,
          };
        }),
      );

    // Cartões: alguns para hoje (novos ou vencidos), outros mais adiante.
    const card = (
      s: Subject,
      front: string,
      back: string,
      dueIn: number,
      intervalDays: number,
    ): Flashcard => ({
      id: newId(),
      subjectId: s.id,
      front,
      back,
      createdAt: subDays(new Date(), 20).toISOString(),
      dueDate: isoDaysFromToday(dueIn),
      intervalDays,
      ease: 2.5,
      reps: intervalDays > 0 ? 2 : 0,
      lapses: 0,
    });
    const cards: Flashcard[] = [
      card(
        portugues,
        "Crase antes de palavra masculina?",
        'Não há crase, salvo quando subentendida a expressão "à moda de" (ex.: sapato à Luís XV).',
        0,
        0,
      ),
      card(
        portugues,
        "Crase antes de verbo?",
        'Nunca: "começou a estudar".',
        0,
        6,
      ),
      card(
        portugues,
        'Uso de "porquê" (junto e com acento)',
        'Substantivo, vem com artigo: "Não sei o porquê da demora".',
        3,
        7,
      ),
      card(
        constitucional,
        "Quais são os fundamentos da República (art. 1º)?",
        "Soberania, cidadania, dignidade da pessoa humana, valores sociais do trabalho e da livre iniciativa, pluralismo político (SoCiDiVaPlu).",
        0,
        0,
      ),
      card(
        constitucional,
        "Remédio constitucional para proteger a liberdade de locomoção",
        "Habeas corpus (art. 5º, LXVIII).",
        -1,
        3,
      ),
      card(
        constitucional,
        "Prazo para impetrar mandado de segurança",
        "120 dias da ciência do ato impugnado.",
        10,
        15,
      ),
      card(
        administrativo,
        "Princípios expressos da Administração (art. 37)",
        "Legalidade, impessoalidade, moralidade, publicidade e eficiência (LIMPE).",
        0,
        0,
      ),
    ];

    const ops: WriteOp[] = [];
    const add = (table: TableName, rows: { id: string }[]) =>
      rows.forEach((value) =>
        ops.push({
          type: "set",
          table,
          value: value as { id: string } & Record<string, unknown>,
        }),
      );
    add("tracks", [facul, trt]);
    add("subjects", [
      constitucional,
      portugues,
      administrativo,
      raciocinio,
      calculo,
      bancoDados,
    ]);
    add("topics", topics);
    add("reviews", reviews);
    add("deadlines", deadlines);
    add("blocks", blocks);
    add("sessions", sessions);
    add("questionLogs", questionLogs);
    add("flashcards", cards);
    store().write(ops);
  }
}
