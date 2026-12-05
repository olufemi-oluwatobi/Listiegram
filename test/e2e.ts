// End-to-end checks against a running local Worker: `npm run dev` (port 8787), then `npm test`.
// BASE=http://localhost:8790 npm test to point elsewhere.
const BASE = process.env.BASE ?? 'http://localhost:8787';
let pass = 0, fail = 0;
const ok = (cond: unknown, name: string, extra?: unknown) => {
  if (cond) { pass++; console.log('  ✓', name); } else { fail++; console.log('  ✗', name, extra ?? ''); }
};

class Client {
  cookie = '';
  async req(path: string, opts: { method?: string; body?: unknown; raw?: Uint8Array; type?: string } = {}) {
    const res = await fetch(BASE + path, {
      method: opts.method ?? (opts.body !== undefined || opts.raw ? 'POST' : 'GET'),
      headers: { ...(this.cookie ? { cookie: this.cookie } : {}), ...(opts.raw ? { 'content-type': opts.type ?? 'image/jpeg' } : opts.body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0]!;
    const text = await res.text();
    let json: any = null; try { json = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, json, text };
  }
  async signIn(email: string) {
    const s = await this.req('/api/auth/start', { body: { email } });
    const v = await this.req('/api/auth/verify', { body: { email, code: s.json.code } });
    return v.json;
  }
}

// a 1×1 JPEG
const JPEG = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='), c => c.charCodeAt(0));

async function main() {
  const stamp = Date.now().toString(36);
  const a = new Client(), b = new Client(), anon = new Client();

  console.log('sign-in');
  ok((await a.req('/api/auth/start', { body: { email: 'not-an-email' } })).status === 400, 'rejects a bad email');
  const first = await a.signIn(`ada+${stamp}@listie.test`);
  ok(first.is_new === true, 'new person is new');
  ok((await a.req('/api/me')).json.handle === null, 'no handle yet');
  ok((await a.req('/api/lists', { body: { form_id: 'top5-books' } })).json.code === 'no_handle', 'needs a handle to make a list');
  ok((await a.req('/api/handles/ab')).json.available === false, 'short handle refused');
  ok((await a.req('/api/me', { method: 'PUT', body: { handle: 'admin' } })).status === 400, 'reserved handle refused');
  const ha = `ada.${stamp}`;
  ok((await a.req('/api/me', { method: 'PUT', body: { handle: ha, name: 'Adaeze', bio: 'Reads too much.' } })).status === 200, 'sets handle');
  ok((await a.req(`/api/handles/${ha}`)).json.available === true, 'own handle shows as available to self');
  await b.signIn(`bo+${stamp}@listie.test`);
  ok((await b.req(`/api/handles/${ha}`)).json.available === false, 'taken for others');
  ok((await b.req('/api/me', { method: 'PUT', body: { handle: ha } })).json.code === 'handle_taken', 'cannot take a taken handle');
  const hb = `bo_${stamp}`;
  await b.req('/api/me', { method: 'PUT', body: { handle: hb } });

  console.log('lists');
  const l0 = (await a.req('/api/lists', { body: { form_id: 'top5-books', style: { skin: 'chrome' } } })).json;
  ok(l0.id && l0.status === 'draft' && l0.items.length === 0, 'creates a draft');
  ok(l0.title === 'Top 5' && /books of \d{4}/.test(l0.subtitle), 'title from the form, with the year');
  ok(l0.style.skin === 'chrome' && l0.style.ranked === true, 'style from the request and the form');
  ok((await anon.req(`/api/lists/${l0.id}`)).status === 404, 'a draft is hidden from others');
  ok((await b.req(`/api/lists/${l0.id}`, { method: 'PATCH', body: { title: 'x' } })).status === 404, 'others cannot edit a draft');

  console.log('catalog');
  const s1 = (await a.req('/api/catalog/search?kind=book&q=tayari')).json.results;
  ok(s1.length >= 3 && s1.every((r: any) => r.kind === 'book'), 'search finds books', s1.length);
  let L = l0;
  for (const r of s1.slice(0, 3)) L = (await a.req(`/api/lists/${l0.id}/items`, { body: { item: r } })).json;
  ok(L.items.length === 3 && L.items[0].title === s1[0].title, 'adds catalog items in order');
  const s2 = (await b.req('/api/catalog/search?kind=book&q=tayari')).json.results;
  ok(s2[0].id, 'an added item is in our catalog now', s2[0]);
  ok((await a.req(`/api/lists/${l0.id}/items`, { body: { item: { title: '' } } })).status === 400, 'rejects an empty item');
  ok((await a.req(`/api/lists/${l0.id}/items`, { body: { item: { kind: 'book', title: 'X', source: 'evil', source_id: '1', image: '/api/img?src=' + encodeURIComponent('https://evil.example/x.jpg') } } })).json.items.at(-1).image === null, 'drops images from hosts not allowed');
  L = (await a.req(`/api/lists/${l0.id}/items/${L.items.at(-1).id}`, { method: 'DELETE' })).json;
  ok(L.items.length === 3, 'removes an item');

  console.log('uploads');
  ok((await a.req('/api/uploads', { raw: new TextEncoder().encode('not an image'), type: 'image/jpeg' })).json.code === 'bad_type', 'checks the file really is an image');
  const up = (await a.req('/api/uploads', { raw: JPEG })).json;
  ok(up.key && up.url, 'uploads a photo');
  const got = await fetch(BASE + up.url);
  ok(got.status === 200 && got.headers.get('content-type') === 'image/jpeg', 'serves it back');
  ok((await b.req(`/api/lists/${l0.id}/items`, { body: { own: { title: 'Mine', upload_key: up.key } } })).status === 404, 'cannot add to someone else’s list');
  L = (await a.req(`/api/lists/${l0.id}/items`, { body: { own: { kind: 'book', title: 'My zine', creator: 'Me', upload_key: up.key, suggest: true } } })).json;
  ok(L.items.length === 4 && L.items[3].image === up.url, 'adds your own with a photo');
  const bUp = (await b.req('/api/uploads', { raw: JPEG })).json;
  ok((await a.req(`/api/lists/${l0.id}/items`, { body: { own: { title: 'Theirs', upload_key: bUp.key } } })).json.code === 'bad_upload', 'cannot use someone else’s upload');
  ok(!(await b.req('/api/catalog/search?kind=book&q=zine')).json.results.some((r: any) => r.title === 'My zine'), 'a suggested item waits for review');

  console.log('editing');
  L = (await a.req(`/api/lists/${l0.id}/items/${L.items[0].id}`, { method: 'PATCH', body: { note: 'Read it twice in a month.' } })).json;
  ok(L.items[0].note === 'Read it twice in a month.', 'saves a note');
  const ids = L.items.map((i: any) => i.id).reverse();
  L = (await a.req(`/api/lists/${l0.id}/order`, { method: 'PUT', body: { ids } })).json;
  ok(L.items.map((i: any) => i.id).join() === ids.join(), 'reorders');
  ok((await a.req(`/api/lists/${l0.id}/order`, { method: 'PUT', body: { ids: ids.slice(1) } })).status === 400, 'refuses a partial order');
  L = (await a.req(`/api/lists/${l0.id}`, { method: 'PATCH', body: { title: 'My top 4', subtitle: 'books, honestly', style: { layout: 'grid', shine: 30, skin: 'nope' } } })).json;
  ok(L.title === 'My top 4' && L.slug === 'my-top-4-books-honestly', 'renames, and the draft address follows', L.slug);
  ok(L.style.layout === 'grid' && L.style.shine === 30 && L.style.skin === 'chrome', 'style saves; unknown skin ignored');

  console.log('publishing');
  const empty = (await a.req('/api/lists', { body: { form_id: 'on-repeat' } })).json;
  ok((await a.req(`/api/lists/${empty.id}/publish`, { body: {} })).json.code === 'empty_list', 'cannot publish an empty list');
  const cover = (await a.req('/api/uploads', { raw: JPEG })).json;
  L = (await a.req(`/api/lists/${l0.id}/publish`, { body: { cover_key: cover.key } })).json;
  ok(L.status === 'published' && L.cover === cover.url, 'publishes with a cover');
  const pub = await anon.req(`/api/u/${ha}/${L.slug}`);
  ok(pub.status === 200 && pub.json.items.length === 4 && !pub.json.mine, 'anyone can open it by address');
  L = (await a.req(`/api/lists/${l0.id}`, { method: 'PATCH', body: { title: 'Renamed' } })).json;
  ok(L.slug === 'my-top-4-books-honestly', 'a shared list keeps its address');
  const page = await anon.req(`/@${ha}/${L.slug}`);
  ok(page.status === 200 && page.text.includes('og:title') && page.text.includes('Renamed') && page.text.includes(cover.url), 'share page has preview tags');
  ok((await anon.req(`/@${ha}`)).text.includes(`(@${ha})`), 'profile page has preview tags');
  await anon.req(`/api/lists/${l0.id}/view`, { body: {} });
  await a.req(`/api/lists/${l0.id}/view`, { body: {} });
  ok((await a.req(`/api/lists/${l0.id}`)).json.views === 1, 'counts views, not the owner’s');

  console.log('copying and saving');
  const copy = (await b.req(`/api/lists/${l0.id}/remix`, { body: {} })).json;
  ok(copy.id !== l0.id && copy.status === 'draft' && copy.items.length === 4 && copy.items.every((i: any) => i.note === null), 'copies into a draft, without notes');
  ok(copy.remix_of?.handle === ha, 'remembers where it came from');
  ok((await a.req(`/api/lists/${l0.id}`)).json.copies === 1, 'counts the copy');
  ok((await b.req(`/api/lists/${l0.id}/save`, { body: {} })).json.saves === 1, 'saves');
  ok((await b.req(`/api/lists/${l0.id}/save`, { body: {} })).json.saves === 1, 'saving twice counts once');
  const prof = (await b.req(`/api/people/${hb}`)).json;
  ok(prof.mine && prof.saved.length === 1 && prof.drafts.length === 1, 'profile shows saved and drafts to its owner');
  ok((await anon.req(`/api/people/${hb}`)).json.drafts.length === 0, 'drafts are private');
  ok((await b.req(`/api/lists/${l0.id}/save`, { method: 'DELETE' })).json.saves === 0, 'unsaves');
  await a.req(`/api/lists/${l0.id}`, { method: 'PATCH', body: { style: { remix: false } } });
  ok((await b.req(`/api/lists/${l0.id}/remix`, { body: {} })).json.code === 'no_remix', 'copying can be switched off');

  console.log('explore');
  const ex = (await anon.req('/api/explore?category=Books')).json;
  ok(ex.lists.some((x: any) => x.id === l0.id), 'shows up in Explore');
  ok(!(await anon.req('/api/explore?category=Music')).json.lists.some((x: any) => x.id === l0.id), 'only in its category');
  L = (await a.req(`/api/lists/${l0.id}/unpublish`, { body: {} })).json;
  ok(L.status === 'draft' && (await anon.req(`/api/u/${ha}/${L.slug}`)).status === 404, 'taking it down hides it');
  ok((await b.req(`/api/lists/${l0.id}`, { method: 'DELETE' })).status === 404, 'others cannot delete it');
  ok((await a.req(`/api/lists/${l0.id}`, { method: 'DELETE' })).status === 200, 'owner deletes it');
  ok((await b.req(`/api/lists/${copy.id}`)).json.remix_of === null, 'a copy outlives its source');

  console.log('start a list from picks');
  const all = (await a.req('/api/catalog/search?kind=all&q=a')).json.results;
  ok(all.some((r: any) => r.kind === 'book') && all.some((r: any) => r.kind === 'place'), 'searching everything mixes books and places', all.map((r: any) => r.kind));
  const books3 = (await a.req('/api/catalog/search?kind=book&q=tayari')).json.results.slice(0, 3);
  const S = (await a.req('/api/lists', { body: { items: books3 } })).json;
  ok(S.form_id === 'top5-books' && S.items.length === 3 && S.items[0].title === books3[0].title, 'picked books become a ranked books list, in pick order', S.form_id);
  ok(S.title === 'Top 3', 'a "Top 5" template says "Top 3" when three are picked', S.title);
  const places = (await a.req('/api/catalog/search?kind=place&q=a')).json.results.slice(0, 2);
  const mixed = (await a.req('/api/lists', { body: { items: [...books3.slice(0, 2), ...places] } })).json;
  ok(mixed.form_id === 'starter-pack', 'a mix of kinds starts as a starter pack', mixed.form_id);
  ok((await anon.req('/api/lists', { body: { items: books3 } })).status === 401, 'starting a list needs sign-in');
  ok((await a.req('/api/lists', { body: { form_id: 'top-3', items: [...books3, ...places] } })).json.code === 'list_full', 'a chosen template that is too small is refused');

  console.log('switching templates');
  let T = (await a.req(`/api/lists/${S.id}`, { method: 'PATCH', body: { form_id: 'up-next' } })).json;
  ok(T.form_id === 'up-next' && T.title === 'Up next' && T.style.layout === 'grid' && T.items.length === 3, 'switching brings the new look and words, keeps the picks', T.title);
  await a.req(`/api/lists/${S.id}`, { method: 'PATCH', body: { title: 'My shelf' } });
  T = (await a.req(`/api/lists/${S.id}`, { method: 'PATCH', body: { form_id: 'top5-books' } })).json;
  ok(T.title === 'My shelf' && T.style.ranked === true, 'your own words survive a switch', T.title);
  ok((await a.req(`/api/lists/${mixed.id}`, { method: 'PATCH', body: { form_id: 'nope' } })).json.code === 'bad_template', 'unknown template refused');
  const four = (await a.req('/api/lists', { body: { items: [...books3, places[0]] } })).json;
  ok((await a.req(`/api/lists/${four.id}`, { method: 'PATCH', body: { form_id: 'top-3' } })).json.code === 'list_full', 'cannot switch to a template too small for the picks');

  console.log('guests: make first, sign up to export');
  const g = new Client();
  ok((await g.req('/api/me')).status === 401, 'a visitor starts signed out');
  ok((await g.req('/api/auth/guest', { body: {} })).json.guest === true, 'starting a list makes a guest');
  const gm = (await g.req('/api/me')).json;
  ok(gm.guest === true && gm.handle === null && gm.email === '', 'a guest has no handle or email');
  const G = (await g.req('/api/lists', { body: { items: books3 } })).json;
  ok(G.id && G.items.length === 3 && G.owner.handle === null, 'a guest can make a list');
  const gup = (await g.req('/api/uploads', { raw: JPEG })).json;
  ok(!!gup.key, 'a guest can add a photo');
  ok((await g.req(`/api/lists/${G.id}`, { method: 'PATCH', body: { title: 'Guest picks' } })).json.title === 'Guest picks', 'a guest can edit');
  ok((await g.req(`/api/lists/${G.id}/publish`, { body: {} })).json.code === 'guest', 'publishing needs sign-up');
  ok((await g.req(`/api/lists/${S.id}/save`, { body: {} })).json.code === 'guest', 'saving needs sign-up');
  ok((await g.req('/api/me', { method: 'PUT', body: { handle: 'guesty' } })).json.code === 'guest', 'a handle needs sign-up');
  ok((await anon.req(`/api/lists/${G.id}`)).status === 404, 'a guest draft is private');
  const gd = (await g.req('/api/me/drafts')).json.drafts;
  ok(gd.length === 1 && gd[0].id === G.id, 'a guest sees their drafts');
  const before = (await g.req('/api/auth/guest', { body: {} })).json;
  ok((await g.req('/api/me')).json.id === gm.id && before.guest, 'asking again keeps the same guest');

  const signed = await g.signIn(`gina+${stamp}@listie.test`);
  ok(signed.is_new === true, 'signing up from a guest session is a new account');
  const gm2 = (await g.req('/api/me')).json;
  ok(gm2.id === gm.id && gm2.guest === false && gm2.email.startsWith('gina+'), 'the guest becomes the account');
  ok((await g.req(`/api/lists/${G.id}`)).json.title === 'Guest picks', 'the list comes along');
  await g.req('/api/me', { method: 'PUT', body: { handle: `gina_${stamp}` } });
  ok((await g.req(`/api/lists/${G.id}/publish`, { body: {} })).json.status === 'published', 'after sign-up, exporting and sharing work');

  const h = new Client();
  await h.req('/api/auth/guest', { body: {} });
  const H1 = (await h.req('/api/lists', { body: { items: books3 } })).json;
  const hUp = (await h.req('/api/uploads', { raw: JPEG })).json;
  const guestId = (await h.req('/api/me')).json.id;
  const AX = (await a.req('/api/lists', { body: { items: books3 } })).json;   // the account already has a list at the same address
  const back = await h.signIn(`ada+${stamp}@listie.test`);
  ok(back.is_new === false, 'a guest can sign in to an existing account');
  const am = (await h.req('/api/me')).json;
  ok(am.handle === ha && am.id !== guestId, 'and is that account');
  const moved = (await h.req(`/api/lists/${H1.id}`)).json;
  ok(moved.mine && moved.owner.handle === ha, 'the guest draft moves into the account');
  ok(H1.slug === AX.slug && moved.slug !== AX.slug, 'without clashing with a list already at that address', [H1.slug, AX.slug, moved.slug]);
  ok((await h.req(`/api/lists/${H1.id}/items/${moved.items[0].id}`, { method: 'PATCH', body: { upload_key: hUp.key } })).status === 200, 'the guest photos move too');

  console.log('images');
  ok((await anon.req('/api/img?src=' + encodeURIComponent('https://evil.example/a.jpg'))).json.code === 'bad_host', 'image proxy only fetches catalog hosts');
  ok((await anon.req('/api/media/x%2F..%2Fy.jpg')).status === 404, 'media keys are checked');
  ok((await anon.req('/api/admin/suggestions')).status === 401, 'admin needs sign-in');
  ok((await a.req('/api/admin/suggestions')).status === 403, 'admin needs the role');

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
