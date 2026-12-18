import { MAX_SCAN_PAGES } from '../../utils/scan';
import { useScanStore } from '../useScanStore';

function getSession() {
  const session = useScanStore.getState().session;
  if (!session) throw new Error('Expected an active scan session');
  return session;
}

describe('useScanStore', () => {
  beforeEach(() => {
    useScanStore.setState({ session: null });
  });

  it('starts a fresh session with defaults or provided target fields', () => {
    const store = useScanStore.getState();
    const firstId = store.startSession();
    expect(firstId).toMatch(/^scan_/);
    expect(getSession()).toMatchObject({
      id: firstId,
      targetTripId: null,
      initialTitle: null,
      initialDate: null,
      pages: [],
    });
    expect(Number.isNaN(Date.parse(getSession().createdAt))).toBe(false);

    const secondId = store.startSession({
      targetTripId: 'trip_1',
      initialTitle: 'Weekend run',
      initialDate: '2026-12-18',
    });
    expect(secondId).not.toBe(firstId);
    expect(getSession()).toMatchObject({
      id: secondId,
      targetTripId: 'trip_1',
      initialTitle: 'Weekend run',
      initialDate: '2026-12-18',
      pages: [],
    });
  });

  it('adds pending pages in order and caps the session at MAX_SCAN_PAGES', () => {
    const store = useScanStore.getState();
    expect(store.addPages([{ uri: 'file:///0.jpg', source: 'camera' }])).toBe(0);

    store.startSession();
    expect(
      store.addPages([
        { uri: 'file:///1.jpg', source: 'camera' },
        { uri: 'file:///2.jpg', source: 'gallery' },
      ]),
    ).toBe(2);

    const pages = getSession().pages;
    expect(pages.map((page) => page.uri)).toEqual(['file:///1.jpg', 'file:///2.jpg']);
    expect(pages.map((page) => page.source)).toEqual(['camera', 'gallery']);
    expect(pages.every((page) => page.status === 'pending')).toBe(true);
    expect(pages.every((page) => page.text === '' && page.error === null)).toBe(true);
    expect(pages[0]?.id).toMatch(/^scanpage_/);
    expect(pages[0]?.id).not.toBe(pages[1]?.id);

    const bulk = Array.from({ length: MAX_SCAN_PAGES + 3 }, (_, index) => ({
      uri: `file:///bulk-${index}.jpg`,
      source: 'gallery' as const,
    }));
    expect(store.addPages(bulk)).toBe(MAX_SCAN_PAGES - 2);
    expect(getSession().pages).toHaveLength(MAX_SCAN_PAGES);
    expect(store.addPages([{ uri: 'file:///over.jpg', source: 'camera' }])).toBe(0);
    expect(store.addPages([])).toBe(0);
    expect(getSession().pages).toHaveLength(MAX_SCAN_PAGES);
  });

  it('marks pages done and failed, and removes a single page', () => {
    const store = useScanStore.getState();
    store.startSession();
    store.addPages([
      { uri: 'file:///1.jpg', source: 'camera' },
      { uri: 'file:///2.jpg', source: 'gallery' },
    ]);
    const [first, second] = getSession().pages;
    if (!first || !second) throw new Error('Expected two pages');

    store.markPageDone(first.id, 'Rahul:\n2 kg rice');
    expect(getSession().pages[0]).toMatchObject({
      status: 'done',
      text: 'Rahul:\n2 kg rice',
      error: null,
    });

    store.markPageError(second.id, 'failed');
    expect(getSession().pages[1]).toMatchObject({
      status: 'error',
      text: '',
      error: 'failed',
    });

    store.markPageDone(second.id, 'Priya:\ndozen eggs');
    expect(getSession().pages[1]).toMatchObject({
      status: 'done',
      text: 'Priya:\ndozen eggs',
      error: null,
    });

    store.markPageError(second.id, 'unavailable');
    expect(getSession().pages[1]).toMatchObject({
      status: 'error',
      text: '',
      error: 'unavailable',
    });

    const before = getSession();
    store.markPageDone('missing', 'text');
    store.markPageError('missing', 'failed');
    store.removePage('missing');
    expect(getSession()).toBe(before);

    store.removePage(first.id);
    expect(getSession().pages.map((page) => page.id)).toEqual([second.id]);
  });

  it('ignores page updates without a session and clears on demand', () => {
    const store = useScanStore.getState();
    store.addPages([{ uri: 'file:///1.jpg', source: 'camera' }]);
    store.removePage('scanpage_missing');
    store.markPageDone('scanpage_missing', 'text');
    store.markPageError('scanpage_missing', 'failed');
    expect(useScanStore.getState().session).toBeNull();

    store.startSession();
    expect(getSession()).not.toBeNull();
    store.clearSession();
    expect(useScanStore.getState().session).toBeNull();
  });
});
