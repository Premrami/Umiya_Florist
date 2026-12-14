import { describe, expect, it, vi } from 'vitest';
import {
  AnalyticsRuntime,
  analyticsPage,
  safeAnalyticsParameters,
  type AnalyticsAdapter,
} from '../src/lib/analytics';
function setup({
  production = true,
  url = 'https://www.umiyaflorist.com/',
  saved = null as string | null,
} = {}) {
  let current = url;
  const adapter: AnalyticsAdapter = {
    url: () => current,
    readConsent: () => saved,
    saveConsent: vi.fn(),
    command: vi.fn(),
    load: vi.fn(),
    stop: vi.fn(),
    enable: vi.fn(),
    clearCookies: vi.fn(),
    reload: vi.fn(),
  };
  const runtime = new AnalyticsRuntime({ production, measurementId: 'G-1QBZ4YJLR1' }, adapter);
  runtime.restore();
  const events = () => vi.mocked(adapter.command).mock.calls.filter((c) => c[0] === 'event');
  return {
    runtime,
    adapter,
    events,
    navigate: (next: string) => {
      current = next;
      runtime.page();
    },
  };
}
describe('basic consent and production boundaries', () => {
  it('does not load, configure or send events before consent or when declined', () => {
    const { runtime, adapter, events } = setup();
    runtime.page();
    runtime.event('whatsapp_click');
    runtime.lead('private-key', 'General');
    expect(adapter.command).not.toHaveBeenCalled();
    expect(adapter.load).not.toHaveBeenCalled();
    runtime.choose('declined');
    runtime.page();
    expect(adapter.command).not.toHaveBeenCalled();
    expect(adapter.load).not.toHaveBeenCalled();
    expect(events()).toEqual([]);
  });
  it('defaults all storage to denied, grants only analytics, and uses one async tag after acceptance', () => {
    const { runtime, adapter, events } = setup();
    runtime.choose('accepted');
    runtime.page();
    runtime.choose('accepted');
    const calls = vi.mocked(adapter.command).mock.calls;
    expect(calls[0]).toEqual([
      'consent',
      'default',
      expect.objectContaining({
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      }),
    ]);
    expect(calls).toContainEqual([
      'consent',
      'update',
      expect.objectContaining({
        analytics_storage: 'granted',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      }),
    ]);
    expect(calls).toContainEqual([
      'config',
      'G-1QBZ4YJLR1',
      expect.objectContaining({
        send_page_view: false,
        ignore_referrer: true,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      }),
    ]);
    expect(adapter.load).toHaveBeenCalledTimes(1);
    expect(events().filter((c) => c[1] === 'page_view')).toHaveLength(1);
  });
  it('queues global and configuration page-view suppression before loading the SDK', () => {
    const { runtime, adapter, events } = setup();
    runtime.page();
    expect(adapter.command).not.toHaveBeenCalled();
    runtime.choose('accepted');
    const command = vi.mocked(adapter.command);
    const globalIndex = command.mock.calls.findIndex(
      (call) => call[0] === 'set' && typeof call[1] === 'object',
    );
    const configIndex = command.mock.calls.findIndex((call) => call[0] === 'config');
    expect(command.mock.calls[globalIndex][1]).toEqual(
      expect.objectContaining({ send_page_view: false }),
    );
    expect(command.mock.calls[configIndex][2]).toEqual(
      expect.objectContaining({ send_page_view: false }),
    );
    expect(command.mock.invocationCallOrder[globalIndex]).toBeLessThan(
      command.mock.invocationCallOrder[configIndex],
    );
    expect(command.mock.invocationCallOrder[configIndex]).toBeLessThan(
      vi.mocked(adapter.load).mock.invocationCallOrder[0],
    );
    runtime.page();
    runtime.choose('accepted');
    expect(adapter.load).toHaveBeenCalledTimes(1);
    expect(events().filter((call) => call[1] === 'page_view')).toHaveLength(1);
  });
  it('counts back and forward public visits once while ignoring repeated effects and gallery URLs', () => {
    const { runtime, navigate, events } = setup();
    runtime.choose('accepted');
    for (const path of ['/privacy', '/', '/privacy']) {
      navigate('https://www.umiyaflorist.com' + path);
      runtime.page();
      navigate('https://www.umiyaflorist.com' + path + '?gallery=Weddings#photo-2');
    }
    expect(
      events()
        .filter((call) => call[1] === 'page_view')
        .map((call) => (call[2] as { page_location: string }).page_location),
    ).toEqual([
      'https://www.umiyaflorist.com/',
      'https://www.umiyaflorist.com/privacy',
      'https://www.umiyaflorist.com/',
      'https://www.umiyaflorist.com/privacy',
    ]);
  });
  it('restores accepted consent, but ignores invalid persisted values', () => {
    for (const saved of ['accepted', 'declined', 'true', 'malformed']) {
      const { runtime, adapter } = setup({ saved });
      runtime.page();
      expect(adapter.load).toHaveBeenCalledTimes(saved === 'accepted' ? 1 : 0);
    }
  });
  it.each([
    'http://localhost:3000/',
    'http://127.0.0.1:3231/',
    'https://umiyaflorist.netlify.app/',
    'https://deploy-preview-1--umiyaflorist.netlify.app/',
    'https://www.umiyaflorist.com/admin',
    'https://www.umiyaflorist.com/admin/enquiries',
    'https://www.umiyaflorist.com/login',
    'https://www.umiyaflorist.com/login/recover',
    'https://www.umiyaflorist.com/auth/confirm?token=private',
    'https://www.umiyaflorist.com/api/public/inquiries',
    'https://www.umiyaflorist.com/invoice/private',
    'https://www.umiyaflorist.com/unknown-person@example.com',
  ])('never tracks excluded origin or route %s', (url) => {
    const { runtime, adapter } = setup({ url });
    runtime.choose('accepted');
    runtime.event('whatsapp_click');
    expect(adapter.command).not.toHaveBeenCalled();
    expect(adapter.load).not.toHaveBeenCalled();
  });
  it('blocks a preview or development build even if served under the production hostname', () => {
    const { runtime, adapter } = setup({ production: false });
    runtime.choose('accepted');
    expect(adapter.command).not.toHaveBeenCalled();
    expect(adapter.load).not.toHaveBeenCalled();
  });
  it('withdraws immediately, removes cookies and stops loaded SDK timers by reloading', () => {
    const { runtime, adapter, events } = setup();
    runtime.choose('accepted');
    runtime.event('phone_click');
    runtime.choose('declined');
    const count = events().length;
    runtime.event('email_click');
    runtime.page();
    expect(events()).toHaveLength(count);
    expect(adapter.stop).toHaveBeenCalledWith('G-1QBZ4YJLR1');
    expect(adapter.clearCookies).toHaveBeenCalledTimes(1);
    expect(adapter.reload).toHaveBeenCalledTimes(1);
    expect(adapter.saveConsent).toHaveBeenLastCalledWith('declined');
  });
  it('pauses tracking on private client navigation and counts public transitions once', () => {
    const { runtime, navigate, adapter, events } = setup();
    runtime.choose('accepted');
    navigate('https://www.umiyaflorist.com/privacy?email=private@example.com');
    navigate('https://www.umiyaflorist.com/privacy#personal');
    expect(events().filter((c) => c[1] === 'page_view')).toHaveLength(2);
    navigate('https://www.umiyaflorist.com/admin');
    runtime.event('email_click');
    expect(events()).toHaveLength(2);
    expect(adapter.stop).toHaveBeenCalled();
    expect(adapter.reload).toHaveBeenCalledTimes(1);
    navigate('https://www.umiyaflorist.com/');
    expect(events()).toHaveLength(3);
  });
  it('survives blocked scripts, storage errors and SDK errors', () => {
    const { runtime, adapter, events } = setup();
    vi.mocked(adapter.saveConsent).mockImplementation(() => {
      throw Error('blocked');
    });
    runtime.choose('accepted');
    const failed = vi.mocked(adapter.load).mock.calls[0][1];
    failed();
    runtime.event('phone_click');
    expect(events()).toHaveLength(1);
    const broken = setup();
    vi.mocked(broken.adapter.command).mockImplementation(() => {
      throw Error('SDK error');
    });
    expect(() => broken.runtime.choose('accepted')).not.toThrow();
    expect(() => broken.runtime.event('phone_click')).not.toThrow();
  });
});
describe('payload allowlists and retry-safe leads', () => {
  it('discards query strings, hashes, campaigns, referrers and dynamic page titles', () => {
    const url =
      'https://www.umiyaflorist.com/?name=Private+Customer&email=private@example.com&utm_source=private@example.com&gclid=private-token#private-message';
    expect(analyticsPage(url)).toEqual({
      page_location: 'https://www.umiyaflorist.com/',
      page_referrer: '',
      page_title: 'Umiya Florist | Wedding & Event Flower Decoration',
    });
    const { runtime, events } = setup({ url });
    runtime.choose('accepted');
    runtime.event('whatsapp_click', {
      name: 'Private Customer',
      phone: '+919876543210',
      email: 'private@example.com',
      message: 'private message',
      link_url: 'https://wa.me/123?text=private',
      caption: 'private caption',
      id: 'private-id',
      page_location: url,
      page_title: 'Private Customer',
      page_referrer: 'https://example.com/private',
      decoration_category: 'Weddings',
      button_location: 'gallery',
    });
    expect(events()[1][2]).toEqual({
      decoration_category: 'Weddings',
      button_location: 'gallery',
      ...analyticsPage(url),
      send_to: 'G-1QBZ4YJLR1',
    });
    expect(JSON.stringify(events())).not.toMatch(
      /Private Customer|private@example|private-token|private caption|private-id|wa.me|utm_|gclid/,
    );
  });
  it('drops unknown categories, locations and enquiry types rather than forwarding free text', () => {
    expect(
      safeAnalyticsParameters({
        decoration_category: 'My private wedding',
        button_location: 'private@example.com',
        enquiry_type: 'Bouquet: Personal Name',
      }),
    ).toEqual({});
  });
  it('counts a backend-confirmed idempotency key only once and never transmits it', () => {
    const { runtime, events } = setup();
    runtime.choose('accepted');
    runtime.lead('internal-retry-key', 'General');
    runtime.lead('internal-retry-key', 'General');
    runtime.lead('different-key', 'Event Decoration');
    expect(events().filter((c) => c[1] === 'generate_lead')).toHaveLength(2);
    expect(JSON.stringify(events())).not.toContain('internal-retry-key');
  });
  it('does not retroactively send a pre-consent successful enquiry or interaction', () => {
    const { runtime, events } = setup();
    runtime.lead('before-consent', 'General');
    runtime.event('intro_complete');
    runtime.choose('accepted');
    runtime.lead('before-consent', 'General');
    expect(events().map((c) => c[1])).toEqual(['page_view']);
  });
});
