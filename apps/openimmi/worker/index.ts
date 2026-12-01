import { createNewsWorker } from '@skeleton-key/kit/news';
import sources from '../config/news-sources.json';

// The Worker only serves /api/* and the hourly refresh; static assets bypass it.
export default createNewsWorker(sources, {
  userAgent: 'skeleton-key-news/1.0 (+https://github.com/igorbnd/skeleton-key)',
});
