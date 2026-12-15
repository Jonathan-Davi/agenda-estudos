// Cópia dos tipos do contrato HTTP. Fonte da verdade: api/_lib/assistant.ts (o app não importa de api/).
export type ChatMessage = { role: 'user' | 'assistant'; text: string }
export type AssistantRequest = { messages: ChatMessage[]; context: string }
export type AssistantReply = { text: string; proposals: { kind: 'conteudo'; summary: string; content: unknown }[] }
