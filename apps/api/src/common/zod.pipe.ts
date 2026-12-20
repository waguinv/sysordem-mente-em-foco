import { HttpStatus, type PipeTransform, UnprocessableEntityException } from "@nestjs/common";
import type { z } from "zod";

/** Valida o corpo com um schema de @mef/shared; devolve 422 com mensagens em pt-BR, sem ecoar valores. */
export class ZodPipe<S extends z.ZodType> implements PipeTransform<unknown, z.infer<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.infer<S> {
    const r = this.schema.safeParse(value);
    if (r.success) return r.data;
    throw new UnprocessableEntityException({
      statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      code: "validation_error",
      message: "Confira os campos destacados.",
      fields: r.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
    });
  }
}
