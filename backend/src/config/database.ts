import mongoose from 'mongoose';
import { env } from './env';
import { logger } from '../utils/logger';

export async function connectDatabase(): Promise<void> {
  await mongoose.connect(env.DATABASE_URL);
  logger.info('MongoDB connected');
}

mongoose.connection.on('error', (err: Error) => {
  logger.error('MongoDB connection error', { err: err.message });
});

export { mongoose };
