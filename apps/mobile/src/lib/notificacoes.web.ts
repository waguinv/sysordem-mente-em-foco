import type { Permissao } from "./notificacoes";

/** Navegador: não há aviso agendado sem servidor, então o lembrete só existe no app do celular. */
export const temNotificacoes = false;
export const verPermissao = async (): Promise<Permissao> => "bloqueada";
export const pedirPermissao = async (): Promise<Permissao> => "bloqueada";
export const cancelarLembretes = async (): Promise<void> => undefined;
export const agendarLembretes = async (_datas: Date[]): Promise<void> => undefined;
export const configurarNotificacoes = (): void => undefined;
