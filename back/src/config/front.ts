import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

/**
 * En producción el back también sirve el front ya compilado (front/dist), así queda una sola URL.
 * En desarrollo no hace falta: el front corre con Vite y redirige /api al back.
 * Devuelve la carpeta servida, o null si no hay front compilado.
 */
export function servirFront(app: NestExpressApplication): string | null {
  const carpeta = process.env.FRONT_DIST || join(__dirname, '..', '..', '..', 'front', 'dist');
  const indice = join(carpeta, 'index.html');
  if (!existsSync(indice)) return null;

  app.useStaticAssets(carpeta);
  // Las rutas del front (/entrenador/catalogo, /alumno/hoy, ...) las resuelve React: se devuelve index.html.
  app.use((req: Request, res: Response, siguiente: NextFunction) => {
    if (req.method !== 'GET' || req.path === '/api' || req.path.startsWith('/api/')) return siguiente();
    res.sendFile(indice);
  });
  return carpeta;
}
