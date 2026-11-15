import { BadRequestException, ParseUUIDPipe } from '@nestjs/common';

/** ParseUUIDPipe with a Spanish message: Nest's default ends up on screen in English. */
export const UuidPipe = new ParseUUIDPipe({
  exceptionFactory: () =>
    new BadRequestException('El identificador no es válido'),
});
