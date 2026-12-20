import { Injectable, Logger } from "@nestjs/common";

/**
 * Envio de e-mail (recuperação de senha). Fase 0: NÃO há provedor de e-mail configurado.
 * Esta implementação não envia nada e nunca registra o link ou o token em log.
 * Antes de produção: escolher provedor, configurar SPF/DKIM e trocar esta classe.
 */
export abstract class EmailSender {
  abstract enviarRedefinicaoSenha(destino: string, link: string): Promise<void>;
}

@Injectable()
export class EmailSenderDesligado extends EmailSender {
  private readonly logger = new Logger("Email");

  async enviarRedefinicaoSenha(_destino: string, _link: string): Promise<void> {
    this.logger.warn("envio de e-mail não configurado: pedido de redefinição registrado sem envio");
  }
}
