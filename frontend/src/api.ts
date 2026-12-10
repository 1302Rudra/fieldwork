import { configureStore } from '@reduxjs/toolkit';
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

const base = fetchBaseQuery({ baseUrl: '/api/v1', credentials: 'same-origin' });
let refresh: Promise<unknown> | undefined;
export const api = createApi({
  reducerPath: 'shopApi',
  tagTypes: ['Shop'],
  baseQuery: async (args, context, options) => {
    let result = await base(args, context, options);
    const url = typeof args === 'string' ? args : args.url;
    if (result.error?.status === 401 && !/login|logout|signup/.test(url)) {
      refresh ||= Promise.resolve(base({ url: '/account/refresh', method: 'POST' }, context, options))
        .finally(() => { refresh = undefined; });
      await refresh;
      result = await base(args, context, options);
    }
    return result;
  },
  endpoints: build => ({
    read: build.query<unknown, string>({ query: path => path, providesTags: ['Shop'] }),
    write: build.mutation<unknown, { url: string; method?: string; body?: unknown; quiet?: boolean }>({
      query: ({ url, method = 'POST', body }) => ({ url, method, body }),
      invalidatesTags: (_result, error, arg) => error || arg.quiet ? [] : ['Shop'],
    }),
  }),
});
export const store = configureStore({ reducer: { [api.reducerPath]: api.reducer }, middleware: get => get().concat(api.middleware) });
export function useRead<T>(path: string, skip = false, pollingInterval = 0) {
  const result = api.useReadQuery(path, { skip, pollingInterval });
  return { ...result, data: result.currentData as T | undefined };
}
export async function write<T = unknown>(url: string, body?: unknown, method?: string, quiet = false) {
  const operation = store.dispatch(api.endpoints.write.initiate({ url, body, method, quiet }, { track: false }));
  return await operation.unwrap() as T;
}
export function message(error: unknown) {
  return (error as { data?: { message?: string } })?.data?.message ||
    (error instanceof Error ? error.message : 'Something went wrong. Please try again.');
}
