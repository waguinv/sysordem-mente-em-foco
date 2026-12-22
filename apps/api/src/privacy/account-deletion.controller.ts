import {
  excluirContaPublicaSchema,
  excluirContaSchema,
  type ExcluirContaEntrada,
  type ExcluirContaPublicaEntrada,
  type ExclusaoResposta,
} from "@mef/shared";
import { Body, Controller, Delete, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { minutes, SkipThrottle, Throttle } from "@nestjs/throttler";

import { AuthGuard, UsuarioId } from "../auth/auth.guard.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { AccountDeletionService } from "./account-deletion.service.js";

@ApiTags("privacy")
@Controller()
export class AccountDeletionController {
  constructor(private readonly exclusao: AccountDeletionService) {}

  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @SkipThrottle({ account: true })
  @Throttle({ default: { limit: 10, ttl: minutes(15) } })
  @Delete("me")
  excluir(@UsuarioId() userId: string, @Body(new ZodPipe(excluirContaSchema)) dados: ExcluirContaEntrada): Promise<ExclusaoResposta> {
    return this.exclusao.pedirLogado(userId, dados.password);
  }

  @Throttle({ default: { limit: 30, ttl: minutes(15) }, account: { limit: 5, ttl: minutes(15) } })
  @HttpCode(HttpStatus.OK)
  @Post("account-deletion")
  excluirPublico(@Body(new ZodPipe(excluirContaPublicaSchema)) dados: ExcluirContaPublicaEntrada): Promise<ExclusaoResposta> {
    return this.exclusao.pedirPublico(dados);
  }
}
