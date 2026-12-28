import { createAnalyzer } from './analysis/analyzer.factory';
import app from './app';
import { env } from './config/env';
import { connectDB } from './config/db';
import { queueUnfinishedAnalyses, resetOutdatedAnalyses } from './services/analysis.service';

const start = async (): Promise<void> => {
  try {
    createAnalyzer(env.analyzerVersion); // fail at startup on an unknown ANALYZER_VERSION
    await connectDB(env.mongodbUri);
    await resetOutdatedAnalyses();
    app.listen(env.port, () => {
      console.log(`Server listening on ${env.port}`);
    });
    // Not awaited: the server is already listening while this runs.
    queueUnfinishedAnalyses().catch((error) => {
      console.error('Failed to queue unfinished analyses:', error);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

start();
