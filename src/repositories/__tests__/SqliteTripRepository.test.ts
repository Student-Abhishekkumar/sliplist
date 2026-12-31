import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS } from '../../db/migrations';
import { scaleGroupQuantities, SqliteTripRepository } from '../SqliteTripRepository';

/**
 * Minimal async adapter around Node's built-in SQLite that mirrors the subset
 * of expo-sqlite's API used by the repository. This lets the real repository
 * SQL run against an in-memory database in Jest (no device or native module).
 */
type SqlParam = string | number | null;

class TestDatabase {
  private readonly db: DatabaseSync;

  constructor() {
    this.db = new DatabaseSync(':memory:');
    this.db.exec('PRAGMA foreign_keys = ON;');
    // Apply every migration in order, mirroring db/database.ts::runMigrations.
    for (const migration of MIGRATIONS) {
      this.db.exec(migration.up);
      this.db.exec(`PRAGMA user_version = ${migration.version};`);
    }
  }

  private static flatten(params: unknown[]): SqlParam[] {
    if (params.length === 1 && Array.isArray(params[0])) {
      return params[0] as SqlParam[];
    }
    return params as SqlParam[];
  }

  async execAsync(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async runAsync(
    sql: string,
    ...params: unknown[]
  ): Promise<{ changes: number; lastInsertRowId: number }> {
    const result = this.db.prepare(sql).run(...TestDatabase.flatten(params));
    return {
      changes: Number(result.changes),
      lastInsertRowId: Number(result.lastInsertRowid),
    };
  }

  async getFirstAsync<T>(sql: string, ...params: unknown[]): Promise<T | null> {
    const row = this.db.prepare(sql).get(...TestDatabase.flatten(params));
    return row === undefined ? null : (row as T);
  }

  async getAllAsync<T>(sql: string, ...params: unknown[]): Promise<T[]> {
    return this.db.prepare(sql).all(...TestDatabase.flatten(params)) as T[];
  }

  async withExclusiveTransactionAsync(task: (txn: TestDatabase) => Promise<void>): Promise<void> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      await task(this);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
}

let mockDb: TestDatabase;

jest.mock('../../db/database', () => ({
  getDatabase: () => Promise.resolve(mockDb),
}));

const repo = new SqliteTripRepository();

beforeEach(() => {
  mockDb = new TestDatabase();
});

async function seedTrip() {
  const trip = await repo.createTrip({ title: 'Sunday grocery run', date: '2026-12-18' });
  const rahul = await repo.addPerson(trip.id, { name: 'Rahul', phone: '9876543210' });
  const priya = await repo.addPerson(trip.id, { name: 'Priya' });
  return { trip, rahul, priya };
}

describe('SqliteTripRepository — trips and people', () => {
  it('creates a trip with defaults and lists it as active', async () => {
    const trip = await repo.createTrip({ title: '  Sunday   grocery  ', date: '2026-12-18' });
    expect(trip).toMatchObject({
      title: 'Sunday grocery',
      date: '2026-12-18',
      status: 'open',
      roundOffMode: 'none',
      extraChargesPaise: 0,
    });

    const active = await repo.listTrips({ status: 'open' });
    expect(active).toHaveLength(1);
    expect(active[0]).toMatchObject({ id: trip.id, peopleCount: 0, itemCount: 0, peopleNames: [] });
    expect(await repo.listHistory()).toEqual([]);
  });

  it('creates a trip with its first person atomically', async () => {
    const trip = await repo.createTripWithPerson(
      { title: 'Market slip', date: '2026-12-18' },
      { name: 'Me' },
    );
    const detail = await repo.getTripDetail(trip.id);
    expect(detail?.people.map((person) => person.name)).toEqual(['Me']);
    await expect(
      repo.createTripWithPerson({ title: 'Bad', date: '2026-12-18' }, { name: '' }),
    ).rejects.toThrow('Enter a name.');
    expect(await repo.listTrips({ status: 'open' })).toHaveLength(1);
  });

  it('rejects invalid trip input', async () => {
    await expect(repo.createTrip({ title: '   ', date: '2026-12-18' })).rejects.toThrow('Enter a trip name.');
    await expect(repo.createTrip({ title: 'Trip', date: '2026-02-31' })).rejects.toThrow('Pick a valid date.');
  });

  it('adds, updates, and cleans up people in sort order', async () => {
    const { trip, rahul, priya } = await seedTrip();
    expect(rahul.sortOrder).toBe(0);
    expect(priya.sortOrder).toBe(1);
    expect(rahul.phone).toBe('9876543210');
    expect(priya.phone).toBeNull();

    await repo.updatePerson(priya.id, { name: 'Priya Sharma', phone: '+91 98765 43210' });
    const detail = await repo.getTripDetail(trip.id);
    expect(detail?.people.map((p) => p.name)).toEqual(['Rahul', 'Priya Sharma']);
    expect(detail?.people[1]?.phone).toBe('+91 98765 43210');

    await expect(repo.addPerson(trip.id, { name: '' })).rejects.toThrow('Enter a name.');
    await expect(repo.addPerson(trip.id, { name: 'Bad', phone: '123' })).rejects.toThrow(
      'Enter a valid phone number',
    );
  });

  it('cascades deletes from trip to people, items, and groups', async () => {
    const { trip, rahul, priya } = await seedTrip();
    await repo.addItem(rahul.id, { name: 'Sugar', qtyMilli: 2000, unit: 'kg' });
    await repo.addItem(priya.id, { name: 'Sugar', qtyMilli: 3000, unit: 'kg' });
    await repo.addItem(rahul.id, { name: 'Rice', qtyMilli: 1000, unit: 'kg' });

    await repo.deleteTrip(trip.id);
    expect(await repo.getTrip(trip.id)).toBeNull();
    expect(await repo.getTripDetail(trip.id)).toBeNull();
    expect(await mockDb.getAllAsync('SELECT * FROM people')).toHaveLength(0);
    expect(await mockDb.getAllAsync('SELECT * FROM items')).toHaveLength(0);
    expect(await mockDb.getAllAsync('SELECT * FROM purchase_groups')).toHaveLength(0);
  });
});

describe('SqliteTripRepository — items and shared groups', () => {
  it('auto-groups identical name+unit across people into one purchase group', async () => {
    const { trip, rahul, priya } = await seedTrip();

    await repo.addItem(rahul.id, { name: 'Sugar', qtyMilli: 2000, unit: 'kg', note: '  fine  ' });
    await repo.addItem(rahul.id, { name: 'Rice', qtyMilli: 1000, unit: 'kg' });
    await repo.addItem(priya.id, { name: '  sugar ', qtyMilli: 3000, unit: 'kg' });

    const detail = await repo.getTripDetail(trip.id);
    const rahulSugar = detail?.people[0]?.items.find((i) => i.name === 'Sugar');
    const priyaSugar = detail?.people[1]?.items[0];
    expect(rahulSugar?.qtyMilli).toBe(2000);
    expect(rahulSugar?.note).toBe('fine');
    expect(priyaSugar?.name).toBe('sugar');
    // Same normalized name + unit -> both rows point at the same group.
    expect(rahulSugar?.groupId).toBe(priyaSugar?.groupId);

    const groups = await mockDb.getAllAsync<{ name_key: string; unit: string }>(
      'SELECT name_key, unit FROM purchase_groups ORDER BY name_key',
    );
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.name_key)).toEqual(['rice', 'sugar']);

    expect(await repo.listTrips({ status: 'open' })).toMatchObject([
      { id: trip.id, peopleCount: 2, itemCount: 3 },
    ]);
  });

  it('keeps the same item name with different units in separate groups', async () => {
    const { rahul, priya } = await seedTrip();
    await repo.addItem(rahul.id, { name: 'Milk', qtyMilli: 2000, unit: 'ml' });
    await repo.addItem(priya.id, { name: 'Milk', qtyMilli: 2, unit: 'L' });
    expect(await mockDb.getAllAsync('SELECT * FROM purchase_groups')).toHaveLength(2);
  });

  it('rejects invalid item input', async () => {
    const { rahul } = await seedTrip();
    await expect(repo.addItem(rahul.id, { name: ' ', qtyMilli: 1000, unit: 'kg' })).rejects.toThrow(
      'Enter an item name.',
    );
    await expect(repo.addItem(rahul.id, { name: 'Sugar', qtyMilli: 0, unit: 'kg' })).rejects.toThrow(
      'Quantity must be greater than zero.',
    );
    await expect(repo.addItem(rahul.id, { name: 'Sugar', qtyMilli: 1000, unit: 'box' as never })).rejects.toThrow(
      'Choose a valid unit.',
    );
  });

  it('re-groups an item when its unit changes and cleans up the empty group', async () => {
    const { trip, rahul, priya } = await seedTrip();
    await repo.addItem(rahul.id, { name: 'Sugar', qtyMilli: 2000, unit: 'kg' });
    const priyaSugar = await repo.addItem(priya.id, { name: 'Sugar', qtyMilli: 1000, unit: 'kg' });
    const rahulRice = await repo.addItem(rahul.id, { name: 'Rice', qtyMilli: 1000, unit: 'kg' });

    // Move Priya's sugar into her own 'g' group by changing unit.
    await repo.updateItem(priyaSugar.id, { unit: 'g', qtyMilli: 250 });

    const detail = await repo.getTripDetail(trip.id);
    const sugarKg = detail?.people[0]?.items.find((i) => i.name === 'Sugar');
    const sugarG = detail?.people[1]?.items.find((i) => i.name === 'Sugar');
    expect(sugarKg?.unit).toBe('kg');
    expect(sugarG?.unit).toBe('g');
    expect(sugarKg?.groupId).not.toBe(sugarG?.groupId);

    // Rename Rahul's rice -> it moves to a fresh group and the old rice group is removed.
    // Sugar keeps two groups (one per unit): kg for Rahul, g for Priya.
    await repo.updateItem(rahulRice.id, { name: 'Basmati Rice' });
    const renamed = await repo.getItem(rahulRice.id);
    expect(renamed?.groupId).not.toBe(rahulRice.groupId);
    const groupsAfter = await mockDb.getAllAsync<{ name_key: string }>(
      'SELECT name_key FROM purchase_groups ORDER BY name_key',
    );
    expect(groupsAfter.map((g) => g.name_key)).toEqual(['basmati rice', 'sugar', 'sugar']);
    const rahulRiceGroups = await mockDb.getAllAsync<{ name_key: string }>(
      `SELECT pg.name_key FROM purchase_groups pg
       JOIN items i ON i.group_id = pg.id
       WHERE i.id = ?`,
      rahulRice.id,
    );
    expect(rahulRiceGroups).toEqual([{ name_key: 'basmati rice' }]);
  });

  it('deletes an item and removes its group only when empty', async () => {
    const { trip, rahul, priya } = await seedTrip();
    const rahulSugar = await repo.addItem(rahul.id, { name: 'Sugar', qtyMilli: 2000, unit: 'kg' });
    const priyaSugar = await repo.addItem(priya.id, { name: 'Sugar', qtyMilli: 3000, unit: 'kg' });
    const rahulRice = await repo.addItem(rahul.id, { name: 'Rice', qtyMilli: 1000, unit: 'kg' });

    await repo.deleteItem(rahulRice.id);
    expect(await repo.getItem(rahulRice.id)).toBeNull();
    expect(await mockDb.getAllAsync('SELECT * FROM purchase_groups')).toHaveLength(1);

    await repo.deleteItem(rahulSugar.id);
    // Shared sugar group still has Priya's row.
    expect(await mockDb.getAllAsync('SELECT * FROM purchase_groups')).toHaveLength(1);
    expect(await repo.getTripDetail(trip.id)).toMatchObject({
      people: [
        { name: 'Rahul', items: [] },
        { name: 'Priya', items: [{ id: priyaSugar.id }] },
      ],
    });

    await repo.deleteItem(priyaSugar.id);
    expect(await mockDb.getAllAsync('SELECT * FROM purchase_groups')).toHaveLength(0);
  });

  it('cleans up orphaned groups when a person is deleted', async () => {
    const { trip, rahul, priya } = await seedTrip();
    await repo.addItem(rahul.id, { name: 'Sugar', qtyMilli: 2000, unit: 'kg' });
    await repo.addItem(rahul.id, { name: 'Rice', qtyMilli: 1000, unit: 'kg' });
    await repo.addItem(priya.id, { name: 'Sugar', qtyMilli: 3000, unit: 'kg' });

    await repo.deletePerson(rahul.id);
    const detail = await repo.getTripDetail(trip.id);
    expect(detail?.people.map((p) => p.name)).toEqual(['Priya']);
    const groups = await mockDb.getAllAsync<{ name_key: string }>('SELECT name_key FROM purchase_groups');
    expect(groups.map((g) => g.name_key)).toEqual(['sugar']);
  });
});

describe('SqliteTripRepository — shopping mode and extras', () => {
  async function seedThreeWithSugar() {
    const { trip, rahul, priya } = await seedTrip();
    const anu = await repo.addPerson(trip.id, { name: 'Anu' });
    await repo.addItem(rahul.id, { name: 'Sugar', qtyMilli: 2000, unit: 'kg' });
    await repo.addItem(priya.id, { name: 'Sugar', qtyMilli: 3000, unit: 'kg' });
    await repo.addItem(anu.id, { name: 'Sugar', qtyMilli: 1000, unit: 'kg' });
    const data = await repo.getShoppingData(trip.id);
    const sugar = data?.items.find((item) => item.nameKey === 'sugar');
    if (!sugar) throw new Error('Expected a Sugar shopping item');
    return { trip, rahul, priya, anu, sugar };
  }

  it('returns shopping data with merged participants ordered by trip people order', async () => {
    const { trip, rahul, priya, sugar } = await seedThreeWithSugar();
    const data = await repo.getShoppingData(trip.id);
    expect(data?.trip.id).toBe(trip.id);
    expect(data?.people.map((person) => person.name)).toEqual(['Rahul', 'Priya', 'Anu']);
    expect(data?.items).toHaveLength(1);
    expect(data?.items[0]).toMatchObject({
      id: sugar.id,
      name: 'Sugar',
      nameKey: 'sugar',
      unit: 'kg',
      pricePaise: 0,
      bought: false,
      totalQtyMilli: 6000,
    });
    expect(data?.items[0]?.participants.map((p) => [p.personName, p.qtyMilli])).toEqual([
      ['Rahul', 2000],
      ['Priya', 3000],
      ['Anu', 1000],
    ]);
    expect(data?.items[0]?.participants[0]?.itemIds).toHaveLength(1);

    expect(await repo.getShoppingData('missing')).toBeNull();
    // Rahul's phone and ids are untouched.
    expect(data?.people[0]).toMatchObject({ id: rahul.id, phone: '9876543210' });
    expect(data?.people[1]?.id).toBe(priya.id);
  });

  it('updates a group price and bought flag', async () => {
    const { trip, sugar } = await seedThreeWithSugar();

    await repo.updateGroupPrice(sugar.id, 12345);
    await repo.setGroupBought(sugar.id, true);
    const priced = await repo.getShoppingData(trip.id);
    expect(priced?.items[0]).toMatchObject({ pricePaise: 12345, bought: true });

    await repo.updateGroupPrice(sugar.id, 0);
    await repo.setGroupBought(sugar.id, false);
    const reset = await repo.getShoppingData(trip.id);
    expect(reset?.items[0]).toMatchObject({ pricePaise: 0, bought: false });

    await expect(repo.updateGroupPrice(sugar.id, -1)).rejects.toThrow('Enter a valid price.');
    await expect(repo.updateGroupPrice(sugar.id, 1.5)).rejects.toThrow('Enter a valid price.');
    await expect(repo.updateGroupPrice(sugar.id, 100_000_000)).rejects.toThrow('Enter a valid price.');
    await expect(repo.updateGroupPrice('missing', 100)).rejects.toThrow('That item could not be found.');
    await expect(repo.setGroupBought('missing', true)).rejects.toThrow('That item could not be found.');
  });

  it('updates a group total quantity, scaling shared rows proportionally', async () => {
    const { trip, rahul, sugar } = await seedThreeWithSugar();

    // Sugar is shared 2 kg / 3 kg / 1 kg (total 6 kg). Halving the total to
    // 3 kg halves every share and keeps the exact sum.
    await repo.updateGroupQuantity(sugar.id, 3000);
    let data = await repo.getShoppingData(trip.id);
    expect(data?.items[0]?.totalQtyMilli).toBe(3000);
    expect(data?.items[0]?.participants.map((p) => [p.personName, p.qtyMilli])).toEqual([
      ['Rahul', 1000],
      ['Priya', 1500],
      ['Anu', 500],
    ]);

    // Doubling back up restores the exact original shares.
    await repo.updateGroupQuantity(sugar.id, 12000);
    data = await repo.getShoppingData(trip.id);
    expect(data?.items[0]?.participants.map((p) => p.qtyMilli)).toEqual([4000, 6000, 2000]);

    // A single-person line takes the new total directly.
    await repo.addItem(rahul.id, { name: 'Aster', qtyMilli: 1000, unit: 'piece' });
    const aster = (await repo.getShoppingData(trip.id))?.items.find((item) => item.name === 'Aster');
    if (!aster) throw new Error('Expected an Aster line');
    await repo.updateGroupQuantity(aster.id, 2000);
    data = await repo.getShoppingData(trip.id);
    expect(data?.items.find((item) => item.name === 'Aster')).toMatchObject({
      totalQtyMilli: 2000,
      unit: 'piece',
    });

    await expect(repo.updateGroupQuantity(sugar.id, 0)).rejects.toThrow(
      'Quantity must be greater than zero.',
    );
    await expect(repo.updateGroupQuantity(sugar.id, 1.5)).rejects.toThrow(
      'Quantity must be greater than zero.',
    );
    await expect(repo.updateGroupQuantity('missing', 1000)).rejects.toThrow(
      'That item could not be found.',
    );
  });

  it('changes a group unit and keeps scaled shared shares in sync', async () => {
    const { trip, rahul, sugar } = await seedThreeWithSugar();

    await repo.updateGroupQuantity(sugar.id, 3000, 'g');
    const data = await repo.getShoppingData(trip.id);
    expect(data?.items).toHaveLength(1);
    expect(data?.items[0]).toMatchObject({
      id: sugar.id,
      unit: 'g',
      totalQtyMilli: 3000,
    });
    expect(data?.items[0]?.participants.map((p) => p.qtyMilli)).toEqual([1000, 1500, 500]);

    // Every request row carries the new unit too.
    const detail = await repo.getTripDetail(trip.id);
    const units = detail?.people.flatMap((person) => person.items.map((item) => item.unit));
    expect(units).toEqual(['g', 'g', 'g']);

    // A single-person line can switch from piece to kg.
    await repo.addItem(rahul.id, { name: 'Aster', qtyMilli: 1000, unit: 'piece' });
    const aster = (await repo.getShoppingData(trip.id))?.items.find((item) => item.name === 'Aster');
    if (!aster) throw new Error('Expected an Aster line');
    await repo.updateGroupQuantity(aster.id, 2500, 'kg');
    const relabeled = (await repo.getShoppingData(trip.id))?.items.find((item) => item.id === aster.id);
    expect(relabeled).toMatchObject({ unit: 'kg', totalQtyMilli: 2500 });

    await expect(repo.updateGroupQuantity(aster.id, 1000, 'box' as never)).rejects.toThrow(
      'Choose a valid unit.',
    );
    await expect(repo.updateGroupQuantity(aster.id, 0, 'kg')).rejects.toThrow(
      'Quantity must be greater than zero.',
    );
  });

  it('merges into an existing same-name group when changing to its unit', async () => {
    const { trip, rahul, priya } = await seedTrip();
    await repo.addItem(rahul.id, { name: 'Sugar', qtyMilli: 2000, unit: 'kg' });
    await repo.addItem(priya.id, { name: 'Sugar', qtyMilli: 1000, unit: 'g' });

    const before = await repo.getShoppingData(trip.id);
    const kgGroup = before?.items.find((item) => item.unit === 'kg');
    const gGroup = before?.items.find((item) => item.unit === 'g');
    if (!kgGroup || !gGroup) throw new Error('Expected two Sugar groups');
    await repo.updateGroupPrice(kgGroup.id, 10000);
    await repo.setGroupBought(kgGroup.id, true);

    // Relabel Priya's 1 g line to 3 kg: it joins Rahul's priced kg line.
    await repo.updateGroupQuantity(gGroup.id, 3000, 'kg');
    const after = await repo.getShoppingData(trip.id);
    expect(after?.items).toHaveLength(1);
    expect(after?.items[0]).toMatchObject({
      id: kgGroup.id,
      name: 'Sugar',
      unit: 'kg',
      totalQtyMilli: 5000,
      pricePaise: 10000,
      bought: true,
    });
    expect(after?.items[0]?.participants.map((p) => [p.personName, p.qtyMilli])).toEqual([
      ['Rahul', 2000],
      ['Priya', 3000],
    ]);
    expect(await mockDb.getAllAsync('SELECT * FROM purchase_groups')).toHaveLength(1);
    expect(
      await mockDb.getAllAsync('SELECT * FROM items WHERE group_id = ? AND unit = ?', gGroup.id, 'kg'),
    ).toHaveLength(0);

    // Merging a priced source into an unpriced target adopts the price.
    await repo.addItem(rahul.id, { name: 'Milk', qtyMilli: 2000, unit: 'L' });
    await repo.addItem(priya.id, { name: 'Milk', qtyMilli: 500, unit: 'ml' });
    const milk = await repo.getShoppingData(trip.id);
    const litreGroup = milk?.items.find((item) => item.name === 'Milk' && item.unit === 'L');
    const mlGroup = milk?.items.find((item) => item.name === 'Milk' && item.unit === 'ml');
    if (!litreGroup || !mlGroup) throw new Error('Expected two Milk groups');
    await repo.updateGroupPrice(mlGroup.id, 4500);

    await repo.updateGroupQuantity(mlGroup.id, 1000, 'L');
    const merged = await repo.getShoppingData(trip.id);
    const milkAfter = merged?.items.filter((item) => item.name === 'Milk');
    expect(milkAfter).toHaveLength(1);
    expect(milkAfter?.[0]).toMatchObject({ unit: 'L', pricePaise: 4500, totalQtyMilli: 3000 });
  });

  it('scales group quantities exactly, with a 1-milli floor per row', () => {
    expect(scaleGroupQuantities([1000], 5000)).toEqual([5000]);
    expect(scaleGroupQuantities([2000, 3000, 1000], 3000)).toEqual([1000, 1500, 500]);
    // Odd split: largest remainder keeps the sum exact.
    const odd = scaleGroupQuantities([1000, 1000, 1000], 1000);
    expect(odd).toEqual([334, 333, 333]);
    expect(odd.reduce((sum, qty) => sum + qty, 0)).toBe(1000);
    // A tiny share never rounds down to zero while the total allows 1 each.
    expect(scaleGroupQuantities([9999, 1], 2)).toEqual([1, 1]);
    expect(scaleGroupQuantities([], 1000)).toEqual([]);
  });

  it('deletes a whole shopping group and leaves other lines untouched', async () => {
    const { trip, rahul, priya, sugar } = await seedThreeWithSugar();
    await repo.addItem(rahul.id, { name: 'Rice', qtyMilli: 1000, unit: 'kg' });
    await repo.addItem(priya.id, { name: 'Sugar', qtyMilli: 500, unit: 'piece' });
    await repo.updateGroupPrice(sugar.id, 10000);
    await repo.setGroupBought(sugar.id, true);

    expect(
      await mockDb.getAllAsync('SELECT * FROM items WHERE group_id = ?', sugar.id),
    ).toHaveLength(3);

    await repo.deleteGroup(sugar.id);

    const data = await repo.getShoppingData(trip.id);
    expect(data?.items.map((item) => [item.name, item.unit, item.pricePaise])).toEqual([
      ['Rice', 'kg', 0],
      ['Sugar', 'piece', 0],
    ]);
    expect(
      await mockDb.getAllAsync('SELECT * FROM items WHERE group_id = ?', sugar.id),
    ).toHaveLength(0);
    expect(
      await mockDb.getAllAsync('SELECT * FROM purchase_groups WHERE id = ?', sugar.id),
    ).toHaveLength(0);
    // People and their other requested items stay.
    expect(data?.people.map((person) => person.name)).toEqual(['Rahul', 'Priya', 'Anu']);
    expect((await repo.getTripDetail(trip.id))?.people.map((person) => person.items.length)).toEqual([
      1, 1, 0,
    ]);

    await expect(repo.deleteGroup('missing')).rejects.toThrow('That item could not be found.');
  });

  it('splits an unpriced participant into their own separate line and keeps the price', async () => {
    const { trip, rahul, priya, anu, sugar } = await seedThreeWithSugar();
    await repo.updateGroupPrice(sugar.id, 10000);

    // Untick Anu: Rahul + Priya keep the ₹100 line; Anu gets an unpriced line.
    await repo.setGroupParticipants(sugar.id, [rahul.id, priya.id]);

    const data = await repo.getShoppingData(trip.id);
    expect(data?.items).toHaveLength(2);
    const shared = data?.items.find((item) => item.id === sugar.id);
    const separate = data?.items.find((item) => item.id !== sugar.id);
    expect(shared?.pricePaise).toBe(10000);
    expect(shared?.participants.map((p) => [p.personName, p.qtyMilli])).toEqual([
      ['Rahul', 2000],
      ['Priya', 3000],
    ]);
    expect(shared?.totalQtyMilli).toBe(5000);
    expect(separate).toMatchObject({
      name: 'Sugar',
      nameKey: 'sugar',
      unit: 'kg',
      pricePaise: 0,
      bought: false,
      totalQtyMilli: 1000,
    });
    expect(separate?.participants.map((p) => [p.personName, p.qtyMilli])).toEqual([['Anu', 1000]]);
    expect(anu.id).toBeTruthy();
  });

  it('merges another split of the same item back into a shared group', async () => {
    const { trip, rahul, priya, anu, sugar } = await seedThreeWithSugar();
    await repo.updateGroupPrice(sugar.id, 10000);
    await repo.setGroupParticipants(sugar.id, [rahul.id, priya.id]);

    // Add Anu back: her separate group is unpriced, so it is emptied and removed.
    await repo.setGroupParticipants(sugar.id, [rahul.id, priya.id, anu.id]);
    const data = await repo.getShoppingData(trip.id);
    expect(data?.items).toHaveLength(1);
    expect(data?.items[0]?.id).toBe(sugar.id);
    expect(data?.items[0]?.pricePaise).toBe(10000);
    expect(data?.items[0]?.participants.map((p) => p.personName)).toEqual(['Rahul', 'Priya', 'Anu']);
    expect(data?.items[0]?.totalQtyMilli).toBe(6000);
  });

  it('can move a person from a separate unpriced line into another group', async () => {
    const { trip, rahul, priya, anu, sugar } = await seedThreeWithSugar();
    await repo.setGroupParticipants(sugar.id, [rahul.id, priya.id]);
    const split = await repo.getShoppingData(trip.id);
    const anuGroup = split?.items.find((item) => item.participants[0]?.personId === anu.id);
    if (!anuGroup) throw new Error('Expected a separate Anu group');

    // Edit Anu's line to include Priya: Priya leaves the first group (now Rahul only)
    // and joins Anu's line.
    await repo.setGroupParticipants(anuGroup.id, [anu.id, priya.id]);
    const merged = await repo.getShoppingData(trip.id);
    expect(merged?.items).toHaveLength(2);
    const first = merged?.items.find((item) => item.id === sugar.id);
    const second = merged?.items.find((item) => item.id === anuGroup.id);
    expect(first?.participants.map((p) => p.personName)).toEqual(['Rahul']);
    expect(second?.participants.map((p) => [p.personName, p.qtyMilli])).toEqual([
      ['Priya', 3000],
      ['Anu', 1000],
    ]);
    expect(trip.id).toBeTruthy();
  });

  it('rejects invalid participant selections and never drops a priced split', async () => {
    const { trip, rahul, priya, anu, sugar } = await seedThreeWithSugar();
    await expect(repo.setGroupParticipants(sugar.id, [])).rejects.toThrow('Choose at least one person.');
    await expect(repo.setGroupParticipants(sugar.id, [rahul.id, 'stranger'])).rejects.toThrow(
      'Selected people must have requested this item.',
    );
    await expect(repo.setGroupParticipants('missing', [rahul.id])).rejects.toThrow(
      'That item could not be found.',
    );

    // Split Anu out and give her separate line a price.
    await repo.setGroupParticipants(sugar.id, [rahul.id, priya.id]);
    const split = await repo.getShoppingData(trip.id);
    const anuGroup = split?.items.find((item) => item.participants[0]?.personId === anu.id);
    if (!anuGroup) throw new Error('Expected a separate Anu group');
    await repo.updateGroupPrice(anuGroup.id, 3000);

    // Merging Anu back would empty her ₹30 line -> refuse and roll back.
    await expect(repo.setGroupParticipants(sugar.id, [rahul.id, priya.id, anu.id])).rejects.toThrow(
      'another split of this item already has a price',
    );

    const after = await repo.getShoppingData(trip.id);
    expect(after?.items).toHaveLength(2);
    const keptShared = after?.items.find((item) => item.id === sugar.id);
    const keptAnu = after?.items.find((item) => item.id === anuGroup.id);
    expect(keptShared?.participants.map((p) => p.personName)).toEqual(['Rahul', 'Priya']);
    expect(keptAnu).toMatchObject({ pricePaise: 3000 });
    expect(keptAnu?.participants.map((p) => p.personName)).toEqual(['Anu']);

    // Saving the same selection again is a no-op that succeeds.
    await repo.setGroupParticipants(sugar.id, [rahul.id, priya.id]);
  });

  it('adds, updates, deletes extra charges and keeps the trip net cache in sync', async () => {
    const { trip } = await seedTrip();
    expect((await repo.getShoppingData(trip.id))?.extras).toEqual([]);

    const delivery = await repo.addExtra(trip.id, { label: '  Delivery  ', amountPaise: 5000 });
    const discount = await repo.addExtra(trip.id, { label: 'Coupon', amountPaise: -2000 });
    expect(delivery).toMatchObject({ label: 'Delivery', amountPaise: 5000, sortOrder: 0 });
    expect(discount).toMatchObject({ label: 'Coupon', amountPaise: -2000, sortOrder: 1 });
    expect((await repo.getTrip(trip.id))?.extraChargesPaise).toBe(3000);

    const data = await repo.getShoppingData(trip.id);
    expect(data?.extras.map((extra) => [extra.label, extra.amountPaise])).toEqual([
      ['Delivery', 5000],
      ['Coupon', -2000],
    ]);

    await repo.updateExtra(discount.id, { label: 'Festival discount', amountPaise: -2500 });
    expect((await repo.getTrip(trip.id))?.extraChargesPaise).toBe(2500);
    await repo.updateExtra(delivery.id, { amountPaise: 7000 });
    expect((await repo.getTrip(trip.id))?.extraChargesPaise).toBe(4500);

    await repo.deleteExtra(discount.id);
    expect((await repo.getTrip(trip.id))?.extraChargesPaise).toBe(7000);
    expect((await repo.getShoppingData(trip.id))?.extras.map((e) => e.label)).toEqual(['Delivery']);

    await repo.deleteExtra(delivery.id);
    expect((await repo.getTrip(trip.id))?.extraChargesPaise).toBe(0);
    expect((await repo.getShoppingData(trip.id))?.extras).toEqual([]);
  });

  it('validates extra charges and removes them when the trip is deleted', async () => {
    const { trip } = await seedTrip();
    await expect(repo.addExtra(trip.id, { label: '  ', amountPaise: 100 })).rejects.toThrow(
      'Enter a label.',
    );
    await expect(repo.addExtra(trip.id, { label: 'Bag', amountPaise: 0 })).rejects.toThrow(
      'Enter an amount greater than zero.',
    );
    await expect(repo.addExtra(trip.id, { label: 'Bag', amountPaise: 1.5 })).rejects.toThrow(
      'Enter an amount greater than zero.',
    );
    await expect(repo.addExtra('missing', { label: 'Bag', amountPaise: 100 })).rejects.toThrow(
      'That trip could not be found.',
    );
    await expect(repo.updateExtra('missing', { label: 'X' })).rejects.toThrow(
      'That charge could not be found.',
    );
    await expect(repo.deleteExtra('missing')).rejects.toThrow('That charge could not be found.');

    const extra = await repo.addExtra(trip.id, { label: 'Bag', amountPaise: 1000 });
    await expect(repo.updateExtra(extra.id, { label: '' })).rejects.toThrow('Enter a label.');
    await expect(repo.updateExtra(extra.id, { amountPaise: 0 })).rejects.toThrow(
      'Enter an amount greater than zero.',
    );

    await repo.deleteTrip(trip.id);
    expect(await mockDb.getAllAsync('SELECT * FROM trip_extras')).toHaveLength(0);
  });
});

describe('SqliteTripRepository — history and search', () => {
  it('moves completed trips to history and searches person, item, title, and date', async () => {
    const { trip, rahul, priya } = await seedTrip();
    await repo.addItem(rahul.id, { name: 'Toor Dal', qtyMilli: 2000, unit: 'kg' });
    await repo.addItem(priya.id, { name: 'Basmati Rice', qtyMilli: 5000, unit: 'kg' });

    // Open trips are not in history.
    expect(await repo.listHistory()).toHaveLength(0);

    await repo.updateTrip(trip.id, { status: 'completed' });
    const history = await repo.listHistory();
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ id: trip.id, status: 'completed', peopleCount: 2, itemCount: 2 });
    expect(await repo.listTrips({ status: 'open' })).toEqual([]);

    expect((await repo.listHistory('rahul')).map((t) => t.id)).toEqual([trip.id]);
    expect((await repo.listHistory('basmati')).map((t) => t.id)).toEqual([trip.id]);
    expect((await repo.listHistory('grocery')).map((t) => t.id)).toEqual([trip.id]);
    expect((await repo.listHistory('dec 2026')).map((t) => t.id)).toEqual([trip.id]);
    expect((await repo.listHistory('2026-12-18')).map((t) => t.id)).toEqual([trip.id]);
    expect((await repo.listHistory('priya dal')).map((t) => t.id)).toEqual([trip.id]);
    expect(await repo.listHistory('chocolate')).toEqual([]);
  });

  it('orders history newest first and can reopen a trip', async () => {
    const older = await repo.createTrip({ title: 'Older trip', date: '2026-11-01' });
    const newer = await repo.createTrip({ title: 'Newer trip', date: '2026-12-01' });
    await repo.updateTrip(older.id, { status: 'completed' });
    await repo.updateTrip(newer.id, { status: 'completed' });

    expect((await repo.listHistory()).map((t) => t.id)).toEqual([newer.id, older.id]);

    await repo.updateTrip(newer.id, { status: 'open' });
    expect((await repo.listTrips({ status: 'open' })).map((t) => t.id)).toEqual([newer.id]);
    expect((await repo.listHistory()).map((t) => t.id)).toEqual([older.id]);
  });
});

describe('SqliteTripRepository — paste list batches and catalog', () => {
  async function seedCatalogRow(name: string, usageCount: number) {
    await mockDb.runAsync(
      'INSERT INTO item_catalog (id, name, last_price_paise, usage_count) VALUES (?, ?, 0, ?)',
      `cat_${usageCount}_${name}`,
      name,
      usageCount,
    );
  }

  it('lists catalog names ordered by usage and merges distinct item names', async () => {
    const { rahul, priya } = await seedTrip();
    await repo.addItem(rahul.id, { name: 'Basmati Rice', qtyMilli: 1000, unit: 'kg' });
    await repo.addItem(rahul.id, { name: '  toor   dal ', qtyMilli: 500, unit: 'kg' });
    await repo.addItem(priya.id, { name: 'Toor Dal', qtyMilli: 500, unit: 'kg' });

    await seedCatalogRow('Sugar', 5);
    await seedCatalogRow('Milk', 9);
    await seedCatalogRow('sugar', 4);
    await seedCatalogRow('basmati rice', 2);

    const names = await repo.listCatalogNames();
    expect(names).toEqual(['Milk', 'Sugar', 'basmati rice', 'Toor Dal']);
  });

  it('creates a trip with people and items atomically, merging duplicate people and sharing groups', async () => {
    const trip = await repo.createTripWithPeople({
      title: '  Pasted   list ',
      date: '2026-12-18',
      people: [
        {
          name: 'Rahul',
          phone: '9876543210',
          items: [{ name: 'Rice', qtyMilli: 2000, unit: 'kg' }],
        },
        {
          name: ' rahul ',
          phone: '9999999999',
          items: [{ name: '  rice ', qtyMilli: 1000, unit: 'kg', note: ' basmati ' }],
        },
        {
          name: 'Priya',
          items: [
            { name: 'RICE', qtyMilli: 500, unit: 'kg' },
            { name: 'Eggs', qtyMilli: 1000, unit: 'dozen' },
          ],
        },
      ],
    });

    expect(trip).toMatchObject({
      title: 'Pasted list',
      date: '2026-12-18',
      status: 'open',
      roundOffMode: 'none',
      extraChargesPaise: 0,
    });

    const detail = await repo.getTripDetail(trip.id);
    expect(detail?.people.map((p) => p.name)).toEqual(['Rahul', 'Priya']);
    expect(detail?.people.map((p) => p.sortOrder)).toEqual([0, 1]);

    const rahul = detail?.people[0];
    const priya = detail?.people[1];
    expect(rahul?.phone).toBe('9876543210');
    expect(rahul?.items.map((i) => [i.name, i.qtyMilli, i.unit, i.note])).toEqual([
      ['Rice', 2000, 'kg', null],
      ['rice', 1000, 'kg', 'basmati'],
    ]);
    expect(priya?.items.map((i) => [i.name, i.qtyMilli, i.unit, i.note])).toEqual([
      ['RICE', 500, 'kg', null],
      ['Eggs', 1000, 'dozen', null],
    ]);

    const riceItems = [...(rahul?.items ?? []), ...(priya?.items ?? [])].filter(
      (item) => item.name.toLowerCase() === 'rice',
    );
    expect(new Set(riceItems.map((item) => item.groupId)).size).toBe(1);
    expect(riceItems[0]?.groupId).not.toBe(priya?.items[1]?.groupId);

    const groups = await mockDb.getAllAsync<{ name_key: string; unit: string }>(
      'SELECT name_key, unit FROM purchase_groups ORDER BY name_key',
    );
    expect(groups.map((g) => [g.name_key, g.unit])).toEqual([
      ['eggs', 'dozen'],
      ['rice', 'kg'],
    ]);
    expect(await repo.listTrips({ status: 'open' })).toMatchObject([
      { id: trip.id, peopleCount: 2, itemCount: 4 },
    ]);
  });

  it('appends people to an existing trip, merging existing names and auto-grouping items', async () => {
    const { trip, rahul, priya } = await seedTrip();
    await repo.addItem(rahul.id, { name: 'Sugar', qtyMilli: 1000, unit: 'g' });

    await repo.addPeopleToTrip(trip.id, [
      {
        name: 'RAHUL',
        items: [
          { name: 'sugar', qtyMilli: 500, unit: 'g' },
          { name: 'Milk', qtyMilli: 1, unit: 'L' },
        ],
      },
      {
        name: 'priya',
        phone: '9123456780',
        items: [{ name: 'Sugar', qtyMilli: 2000, unit: 'g' }],
      },
      { name: 'Anu', items: [{ name: 'Sugar', qtyMilli: 1000, unit: 'g' }] },
    ]);

    const detail = await repo.getTripDetail(trip.id);
    expect(detail?.people.map((p) => p.name)).toEqual(['Rahul', 'Priya', 'Anu']);
    expect(detail?.people.map((p) => p.sortOrder)).toEqual([0, 1, 2]);
    expect(detail?.people[0]?.id).toBe(rahul.id);
    expect(detail?.people[1]?.id).toBe(priya.id);

    expect(detail?.people[0]?.items.map((i) => [i.name, i.qtyMilli, i.unit])).toEqual([
      ['Sugar', 1000, 'g'],
      ['sugar', 500, 'g'],
      ['Milk', 1, 'L'],
    ]);
    expect(detail?.people[1]?.phone).toBe('9123456780');
    expect(detail?.people[1]?.items).toMatchObject([
      { name: 'Sugar', qtyMilli: 2000, unit: 'g' },
    ]);
    expect(detail?.people[2]?.items).toMatchObject([
      { name: 'Sugar', qtyMilli: 1000, unit: 'g' },
    ]);

    const sugarItems = (detail?.people ?? []).flatMap((p) =>
      p.items.filter((i) => i.name.toLowerCase() === 'sugar'),
    );
    expect(sugarItems).toHaveLength(4);
    expect(new Set(sugarItems.map((i) => i.groupId)).size).toBe(1);

    const groups = await mockDb.getAllAsync<{ name_key: string; unit: string }>(
      'SELECT name_key, unit FROM purchase_groups ORDER BY name_key',
    );
    expect(groups.map((g) => [g.name_key, g.unit])).toEqual([
      ['milk', 'L'],
      ['sugar', 'g'],
    ]);
  });

  it('validates before writing so failed batch saves leave no partial rows', async () => {
    await expect(
      repo.createTripWithPeople({ title: 'Bad', date: '2026-12-18', people: [] }),
    ).rejects.toThrow('Add at least one item.');
    await expect(
      repo.createTripWithPeople({
        title: 'Bad',
        date: '2026-12-18',
        people: [
          { name: 'Rahul', items: [{ name: 'Rice', qtyMilli: 1000, unit: 'kg' }] },
          { name: '', items: [{ name: 'Sugar', qtyMilli: 1000, unit: 'kg' }] },
        ],
      }),
    ).rejects.toThrow('Enter a name.');
    await expect(
      repo.createTripWithPeople({
        title: 'Bad',
        date: '2026-12-18',
        people: [{ name: 'Rahul', items: [{ name: 'Rice', qtyMilli: 0, unit: 'kg' }] }],
      }),
    ).rejects.toThrow('Quantity must be greater than zero.');
    await expect(
      repo.createTripWithPeople({
        title: 'Bad',
        date: '2026-12-18',
        people: [
          {
            name: 'Rahul',
            items: [{ name: 'Rice', qtyMilli: 1000, unit: 'box' as never }],
          },
        ],
      }),
    ).rejects.toThrow('Choose a valid unit.');
    await expect(
      repo.createTripWithPeople({
        title: 'Bad',
        date: '2026-12-18',
        people: [{ name: 'Rahul', items: [{ name: 'Rice', qtyMilli: 1000, unit: 'kg' }] }],
        roundOffMode: 'bad' as never,
      }),
    ).rejects.toThrow('Invalid round-off setting.');

    expect(await mockDb.getAllAsync('SELECT * FROM trips')).toHaveLength(0);
    expect(await mockDb.getAllAsync('SELECT * FROM people')).toHaveLength(0);
    expect(await mockDb.getAllAsync('SELECT * FROM items')).toHaveLength(0);
    expect(await mockDb.getAllAsync('SELECT * FROM purchase_groups')).toHaveLength(0);

    const { trip } = await seedTrip();
    await expect(
      repo.addPeopleToTrip(trip.id, [
        { name: 'Anu', items: [{ name: 'Rice', qtyMilli: 1000, unit: 'kg' }] },
        {
          name: 'Vikram',
          items: [{ name: 'Sugar', qtyMilli: 1000, unit: 'box' as never }],
        },
      ]),
    ).rejects.toThrow('Choose a valid unit.');
    await expect(repo.addPeopleToTrip(trip.id, [])).rejects.toThrow('Add at least one item.');
    await expect(
      repo.addPeopleToTrip('missing', [
        { name: 'Anu', items: [{ name: 'Rice', qtyMilli: 1000, unit: 'kg' }] },
      ]),
    ).rejects.toThrow('That trip could not be found.');

    const detail = await repo.getTripDetail(trip.id);
    expect(detail?.people.map((p) => p.name)).toEqual(['Rahul', 'Priya']);
    expect(await mockDb.getAllAsync('SELECT * FROM items')).toHaveLength(0);
    expect(await mockDb.getAllAsync('SELECT * FROM purchase_groups')).toHaveLength(0);
  });
});

describe('SqliteTripRepository — slip header and numbering', () => {
  const defaults = {
    shopName: '  Sharma Store  ',
    shopAddress: 'MG Road\nSindhoori Line',
    shopPhone: ' 9876543210 ',
    buyerName: ' Rahul ',
    buyerPhone: ' 9123456780 ',
    paymentMode: 'upi' as const,
    gstin: '22aaaaa0000a1z5',
    gstinVisible: true,
    note: ' Goods once sold will not be taken back. ',
    logoUri: ' file:///docs/slip-logos/logo.png ',
    hideFlags: {
      time: true,
      shopAddress: false,
      shopPhone: true,
      buyer: false,
      logo: false,
      upiQr: true,
      note: false,
      paymentMode: false,
    },
  };

  it('applies the v3 migration tables without replacing the existing item catalog', async () => {
    expect(MIGRATIONS[MIGRATIONS.length - 1]?.version).toBe(3);
    const tables = await mockDb.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('item_catalog', 'slips', 'slip_counters', 'item_catalog_aliases') ORDER BY name",
    );
    expect(tables.map((row) => row.name)).toEqual([
      'item_catalog',
      'item_catalog_aliases',
      'slip_counters',
      'slips',
    ]);
    await mockDb.runAsync(
      'INSERT INTO item_catalog (id, name, last_price_paise, usage_count) VALUES (?, ?, ?, ?)',
      'cat_1',
      'Sugar',
      5000,
      1,
    );
    const rows = await mockDb.getAllAsync<{ name: string }>('SELECT name FROM item_catalog');
    expect(rows.map((row) => row.name)).toEqual(['Sugar']);
  });

  it('creates a slip on first ensure with defaults, next number, and counter advance', async () => {
    const { trip } = await seedTrip();
    expect(await repo.getSlip(trip.id)).toBeNull();
    expect(await repo.getSlipCounter()).toBeNull();

    const slip = await repo.ensureSlip(trip.id, {
      prefix: 'sl',
      defaults,
      now: '2026-12-18T09:05:00.000Z',
    });
    expect(slip).toMatchObject({
      tripId: trip.id,
      slipNo: 'SL-0001',
      dateTime: '2026-12-18T09:05:00.000Z',
      tripTitle: trip.title,
      shopName: 'Sharma Store',
      shopAddress: 'MG Road\nSindhoori Line',
      shopPhone: '9876543210',
      buyerName: 'Rahul',
      buyerPhone: '9123456780',
      paymentMode: 'upi',
      gstin: '22AAAAA0000A1Z5',
      gstinVisible: true,
      note: 'Goods once sold will not be taken back.',
      logoUri: 'file:///docs/slip-logos/logo.png',
      hideFlags: defaults.hideFlags,
    });
    expect(await repo.getSlipCounter()).toEqual({ prefix: 'SL', nextNumber: 2 });

    const again = await repo.ensureSlip(trip.id, {
      prefix: 'OTHER',
      defaults: { ...defaults, shopName: 'Changed' },
      now: '2026-12-19T10:00:00.000Z',
    });
    expect(again.id).toBe(slip.id);
    expect(again.slipNo).toBe('SL-0001');
    expect(again.shopName).toBe('Sharma Store');
    expect(await repo.getSlipCounter()).toEqual({ prefix: 'SL', nextNumber: 2 });
    expect(await repo.getSlip(trip.id)).toEqual(slip);
  });

  it('sanitizes malformed defaults when creating a slip', async () => {
    const { trip } = await seedTrip();
    const slip = await repo.ensureSlip(trip.id, {
      prefix: '  !!  ',
      defaults: {
        ...defaults,
        shopName: 'x'.repeat(150),
        paymentMode: 'bitcoin' as never,
        logoUri: '   ',
        gstinVisible: false,
        hideFlags: { time: 'yes', unknown: true } as never,
      },
      now: 'not-a-date',
    }).catch((error: Error) => error);
    expect(slip).toBeInstanceOf(Error);
    expect((slip as Error).message).toBe('Pick a valid date and time.');

    const created = await repo.ensureSlip(trip.id, {
      prefix: '  !!  ',
      defaults: {
        ...defaults,
        shopName: 'x'.repeat(150),
        paymentMode: 'bitcoin' as never,
        logoUri: '   ',
        gstinVisible: false,
        hideFlags: { time: 'yes', unknown: true } as never,
      },
      now: '2026-12-18T09:05:00.000Z',
    });
    expect(created.slipNo).toBe('SL-0001');
    expect(created.shopName).toHaveLength(120);
    expect(created.paymentMode).toBe('cash');
    expect(created.logoUri).toBeNull();
    expect(created.gstinVisible).toBe(false);
    expect(created.hideFlags).toEqual({
      time: false,
      shopAddress: false,
      shopPhone: false,
      buyer: false,
      logo: false,
      upiQr: false,
      note: false,
      paymentMode: false,
    });
  });

  it('allocates increasing numbers, applies prefix changes, and resets without touching existing slips', async () => {
    const first = await repo.createTrip({ title: 'First', date: '2026-12-18' });
    const second = await repo.createTrip({ title: 'Second', date: '2026-12-18' });
    const third = await repo.createTrip({ title: 'Third', date: '2026-12-18' });

    const slip1 = await repo.ensureSlip(first.id, {
      prefix: 'SL',
      defaults,
      now: '2026-12-18T09:05:00.000Z',
    });
    const slip2 = await repo.ensureSlip(second.id, {
      prefix: 'inv',
      defaults,
      now: '2026-12-18T09:06:00.000Z',
    });
    expect(slip1.slipNo).toBe('SL-0001');
    expect(slip2.slipNo).toBe('INV-0002');
    expect(await repo.getSlipCounter()).toEqual({ prefix: 'INV', nextNumber: 3 });

    expect(await repo.resetSlipCounter('bill')).toEqual({ prefix: 'BILL', nextNumber: 1 });
    expect(await repo.getSlipCounter()).toEqual({ prefix: 'BILL', nextNumber: 1 });

    const slip3 = await repo.ensureSlip(third.id, {
      prefix: 'bill',
      defaults,
      now: '2026-12-18T09:07:00.000Z',
    });
    expect(slip3.slipNo).toBe('BILL-0001');
    expect(await repo.getSlipCounter()).toEqual({ prefix: 'BILL', nextNumber: 2 });
    expect((await repo.getSlip(first.id))?.slipNo).toBe('SL-0001');
    expect((await repo.getSlip(second.id))?.slipNo).toBe('INV-0002');

    // An empty prefix falls back to the counter's prefix.
    const fourth = await repo.createTrip({ title: 'Fourth', date: '2026-12-18' });
    const slip4 = await repo.ensureSlip(fourth.id, {
      prefix: '   ',
      defaults,
      now: '2026-12-18T09:08:00.000Z',
    });
    expect(slip4.slipNo).toBe('BILL-0002');
  });

  it('updates per-trip overrides and validates slip input', async () => {
    const { trip } = await seedTrip();
    await repo.ensureSlip(trip.id, {
      prefix: 'SL',
      defaults,
      now: '2026-12-18T09:05:00.000Z',
    });

    const updated = await repo.updateSlip(trip.id, {
      tripTitle: '  Diwali shopping  ',
      dateTime: '2026-12-19T18:30:00.000+05:30',
      shopName: 'New Shop',
      buyerPhone: '9000000000',
      paymentMode: 'card',
      gstin: '22zzzzz9999z1z9',
      gstinVisible: false,
      note: 'Thanks!',
      logoUri: '',
      hideFlags: { time: false, upiQr: true, shopPhone: 'no' } as never,
    });
    expect(updated).toMatchObject({
      slipNo: 'SL-0001',
      tripTitle: 'Diwali shopping',
      dateTime: '2026-12-19T13:00:00.000Z',
      shopName: 'New Shop',
      buyerPhone: '9000000000',
      paymentMode: 'card',
      gstin: '22ZZZZZ9999Z1Z9',
      gstinVisible: false,
      note: 'Thanks!',
      logoUri: null,
    });
    expect(updated.hideFlags).toEqual({
      time: false,
      shopAddress: false,
      shopPhone: false,
      buyer: false,
      logo: false,
      upiQr: true,
      note: false,
      paymentMode: false,
    });
    expect(updated.shopAddress).toBe(defaults.shopAddress);

    const noteOnly = await repo.updateSlip(trip.id, { note: 'Changed only' });
    expect(noteOnly.shopName).toBe('New Shop');
    expect(noteOnly.note).toBe('Changed only');

    await expect(repo.updateSlip(trip.id, { tripTitle: '   ' })).rejects.toThrow(
      'Enter a title for this slip.',
    );
    await expect(repo.updateSlip(trip.id, { dateTime: 'nope' })).rejects.toThrow(
      'Pick a valid date and time.',
    );
    await expect(repo.updateSlip(trip.id, { paymentMode: 'crypto' as never })).rejects.toThrow(
      'Choose a valid payment mode.',
    );
    await expect(repo.updateSlip('missing', { note: 'x' })).rejects.toThrow(
      'That slip could not be found.',
    );
    await expect(
      repo.ensureSlip('missing', { prefix: 'SL', defaults }),
    ).rejects.toThrow('That trip could not be found.');
  });

  it('cascades slip deletion with its trip and keeps the counter', async () => {
    const { trip } = await seedTrip();
    await repo.ensureSlip(trip.id, {
      prefix: 'SL',
      defaults,
      now: '2026-12-18T09:05:00.000Z',
    });
    expect(await mockDb.getAllAsync('SELECT * FROM slips')).toHaveLength(1);

    await repo.deleteTrip(trip.id);
    expect(await repo.getSlip(trip.id)).toBeNull();
    expect(await mockDb.getAllAsync('SELECT * FROM slips')).toHaveLength(0);
    expect(await repo.getSlipCounter()).toEqual({ prefix: 'SL', nextNumber: 2 });
  });
});
