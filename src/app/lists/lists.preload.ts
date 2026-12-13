import { getList } from '../core/api/fn/lists/get-list';
import { getLists } from '../core/api/fn/lists/get-lists';
import { apiContext } from '../core/http/api-context';
import { preload } from '../core/preload';

export const listContext = () => apiContext({ inline: ['not_found'] });

export const preloadLists = preload(getLists, () => ({}));

export const preloadList = preload(
  getList,
  (route) => ({ id: Number(route.paramMap.get('id')) }),
  listContext,
);
