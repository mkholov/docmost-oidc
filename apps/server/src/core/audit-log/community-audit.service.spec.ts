import { CommunityAuditService } from './community-audit.service';

function build(ctx: any) {
  const inserted: any[] = [];
  const db: any = {
    insertInto: () => ({
      values: (rows: any[]) => ({
        execute: async () => {
          inserted.push(...rows);
        },
      }),
    }),
  };
  const cls: any = {
    isActive: () => !!ctx,
    get: () => ctx,
    set: jest.fn(),
  };
  return { service: new CommunityAuditService(db, cls), inserted };
}

const W = '01900000-0000-7000-8000-000000000001';
const U = '01900000-0000-7000-8000-000000000002';

describe('CommunityAuditService', () => {
  it('writes events with request context', async () => {
    const { service, inserted } = build({
      workspaceId: W,
      actorId: U,
      actorType: 'user',
      ipAddress: '::ffff:10.0.0.5',
      userAgent: 'curl',
    });
    service.log({
      event: 'page.created' as any,
      resourceType: 'page' as any,
      resourceId: 'not-a-uuid',
      metadata: { title: 'x' },
    });
    await new Promise((r) => setImmediate(r));
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      workspaceId: W,
      actorId: U,
      ipAddress: '10.0.0.5',
      resourceId: null,
      metadata: JSON.stringify({ title: 'x' }),
    });
  });

  it('skips events without a workspace', async () => {
    const { service, inserted } = build(undefined);
    service.log({ event: 'x' as any, resourceType: 'page' as any });
    await new Promise((r) => setImmediate(r));
    expect(inserted).toHaveLength(0);
  });

  it('records the actor set during login', async () => {
    const ctx: any = { workspaceId: W, actorId: null, actorType: 'user' };
    const { service, inserted } = build(ctx);
    service.setActorId(U);
    service.log({ event: 'user.login' as any, resourceType: 'user' as any });
    await new Promise((r) => setImmediate(r));
    expect(inserted[0].actorId).toBe(U);
  });
});
