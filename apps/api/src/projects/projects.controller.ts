import {
  editarProjetoSchema,
  editarTarefaSchema,
  novaTarefaSchema,
  novoObstaculoSchema,
  novoProjetoSchema,
  type EditarProjetoEntrada,
  type EditarTarefaEntrada,
  type NovaTarefaEntrada,
  type NovoObstaculoEntrada,
  type NovoProjetoEntrada,
  type ObstaculoResposta,
  type ProjetoResposta,
  type ProjetoSalvoResposta,
  type TarefaResposta,
  type TarefaSalvaResposta,
} from "@mef/shared";
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";

import { AuthGuard, UsuarioId } from "../auth/auth.guard.js";
import { erroApi } from "../common/error.filter.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { ObstaclesService } from "./obstacles.service.js";
import { ProjectsService } from "./projects.service.js";

const idProjeto = new ParseUUIDPipe({ exceptionFactory: () => erroApi(HttpStatus.NOT_FOUND, "project_not_found", "Projeto não encontrado.") });
const idObstaculo = new ParseUUIDPipe({ exceptionFactory: () => erroApi(HttpStatus.NOT_FOUND, "obstacle_not_found", "Registro não encontrado.") });
const idTarefa = new ParseUUIDPipe({ exceptionFactory: () => erroApi(HttpStatus.NOT_FOUND, "task_not_found", "Tarefa não encontrada.") });

@ApiTags("projects")
@ApiBearerAuth()
@UseGuards(AuthGuard)
@SkipThrottle({ account: true })
@Controller("projects")
export class ProjectsController {
  constructor(private readonly projetos: ProjectsService) {}

  @Get()
  listar(@UsuarioId() userId: string): Promise<ProjetoResposta[]> {
    return this.projetos.listar(userId);
  }

  @Post()
  criar(@UsuarioId() userId: string, @Body(new ZodPipe(novoProjetoSchema)) dados: NovoProjetoEntrada): Promise<ProjetoSalvoResposta> {
    return this.projetos.criar(userId, dados);
  }

  @Get(":id")
  obter(@UsuarioId() userId: string, @Param("id", idProjeto) id: string): Promise<ProjetoResposta> {
    return this.projetos.obter(userId, id);
  }

  @Patch(":id")
  editar(
    @UsuarioId() userId: string,
    @Param("id", idProjeto) id: string,
    @Body(new ZodPipe(editarProjetoSchema)) dados: EditarProjetoEntrada,
  ): Promise<ProjetoSalvoResposta> {
    return this.projetos.editar(userId, id, dados);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  excluir(@UsuarioId() userId: string, @Param("id", idProjeto) id: string): Promise<void> {
    return this.projetos.excluir(userId, id);
  }

  @Get(":id/tasks")
  listarTarefas(@UsuarioId() userId: string, @Param("id", idProjeto) id: string): Promise<TarefaResposta[]> {
    return this.projetos.listarTarefas(userId, id);
  }

  @Post(":id/tasks")
  criarTarefa(
    @UsuarioId() userId: string,
    @Param("id", idProjeto) id: string,
    @Body(new ZodPipe(novaTarefaSchema)) dados: NovaTarefaEntrada,
  ): Promise<TarefaSalvaResposta> {
    return this.projetos.criarTarefa(userId, id, dados);
  }
}

@ApiTags("tasks")
@ApiBearerAuth()
@UseGuards(AuthGuard)
@SkipThrottle({ account: true })
@Controller("tasks")
export class TasksController {
  constructor(
    private readonly projetos: ProjectsService,
    private readonly obstaculos: ObstaclesService,
  ) {}

  @Get(":id")
  obter(@UsuarioId() userId: string, @Param("id", idTarefa) id: string): Promise<TarefaResposta> {
    return this.projetos.obterTarefa(userId, id);
  }

  @Patch(":id")
  editar(
    @UsuarioId() userId: string,
    @Param("id", idTarefa) id: string,
    @Body(new ZodPipe(editarTarefaSchema)) dados: EditarTarefaEntrada,
  ): Promise<TarefaSalvaResposta> {
    return this.projetos.editarTarefa(userId, id, dados);
  }

  @Post(":id/complete")
  @HttpCode(HttpStatus.OK)
  concluir(@UsuarioId() userId: string, @Param("id", idTarefa) id: string): Promise<TarefaSalvaResposta> {
    return this.projetos.concluirTarefa(userId, id);
  }

  /** Voltar à tarefa travada: fecha o obstáculo aberto e desmarca o horário. */
  @Post(":id/resume")
  @HttpCode(HttpStatus.OK)
  retomar(@UsuarioId() userId: string, @Param("id", idTarefa) id: string): Promise<TarefaSalvaResposta> {
    return this.projetos.retomarTarefa(userId, id);
  }

  @Get(":id/obstacles")
  listarObstaculos(@UsuarioId() userId: string, @Param("id", idTarefa) id: string): Promise<ObstaculoResposta[]> {
    return this.obstaculos.listar(userId, id);
  }

  @Post(":id/obstacles")
  registrarObstaculo(
    @UsuarioId() userId: string,
    @Param("id", idTarefa) id: string,
    @Body(new ZodPipe(novoObstaculoSchema)) dados: NovoObstaculoEntrada,
  ): Promise<TarefaSalvaResposta> {
    return this.obstaculos.registrar(userId, id, dados);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  excluir(@UsuarioId() userId: string, @Param("id", idTarefa) id: string): Promise<void> {
    return this.projetos.excluirTarefa(userId, id);
  }
}

@ApiTags("obstacles")
@ApiBearerAuth()
@UseGuards(AuthGuard)
@SkipThrottle({ account: true })
@Controller("obstacles")
export class ObstaclesController {
  constructor(private readonly obstaculos: ObstaclesService) {}

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  excluir(@UsuarioId() userId: string, @Param("id", idObstaculo) id: string): Promise<void> {
    return this.obstaculos.excluir(userId, id);
  }
}
