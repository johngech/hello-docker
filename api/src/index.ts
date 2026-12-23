import express, { Request, Response } from 'express';
import cors from 'cors';
import { prisma } from './db';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.get('/', (_req: Request, res: Response) => {
  res.json({
    service: 'api',
    endpoints: ['GET /api/health', 'GET /api/message', 'GET /api/messages', 'POST /api/messages'],
  });
});

app.get('/api/health', async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', service: 'api', database: 'ok' });
  } catch {
    res.status(503).json({ status: 'error', service: 'api', database: 'unreachable' });
  }
});

app.get('/api/message', (_req: Request, res: Response) => {
  res.json({
    message: 'Hello from Express API!',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/messages', async (_req: Request, res: Response) => {
  const messages = await prisma.message.findMany({ orderBy: { createdAt: 'desc' } });
  res.json(messages);
});

app.post('/api/messages', async (req: Request, res: Response) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text) {
    res.status(400).json({ error: 'text is required' });
    return;
  }
  const message = await prisma.message.create({ data: { text } });
  res.status(201).json(message);
});

app.listen(PORT, () => {
  console.log(`API server listening on port ${PORT}`);
});
