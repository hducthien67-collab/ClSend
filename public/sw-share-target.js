/* ClSend PWA Share Target Service Worker Hook */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'POST') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.searchParams.get('share_target') !== '1') return;

  event.respondWith(
    (async () => {
      try {
        const formData = await request.formData();
        const title = String(formData.get('title') || '');
        const text = String(formData.get('text') || '');
        const sharedUrl = String(formData.get('url') || '');
        const rawFiles = formData.getAll('files');

        const cache = await caches.open('clsend-share-target');
        const fileEntries = [];
        let fileIdx = 0;

        for (const item of rawFiles) {
          if (item && typeof item === 'object' && 'arrayBuffer' in item && item.size > 0) {
            const key = `/share-target-file/${Date.now()}_${fileIdx++}`;
            await cache.put(
              key,
              new Response(item, {
                headers: {
                  'Content-Type': item.type || 'application/octet-stream',
                },
              })
            );
            fileEntries.push({
              key,
              name: item.name || `shared_${fileIdx}`,
              type: item.type || 'application/octet-stream',
            });
          }
        }

        await cache.put(
          '/share-target-payload',
          new Response(
            JSON.stringify({
              title,
              text,
              url: sharedUrl,
              fileEntries,
            }),
            {
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            }
          )
        );

        return Response.redirect('/?page=send&share_target=1', 303);
      } catch {
        return Response.redirect('/?page=send', 303);
      }
    })()
  );
});
