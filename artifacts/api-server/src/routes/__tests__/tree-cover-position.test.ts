import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: vi.fn(),
}));

const { state, database, treesTable, careLogsTable, careRemindersTable, treePhotosTable } =
  vi.hoisted(() => {
    const treesTable = {
      id: "trees.id",
      userId: "trees.userId",
      status: "trees.status",
      archivedDate: "trees.archivedDate",
      isDormant: "trees.isDormant",
      createdAt: "trees.createdAt",
    };
    const careLogsTable = {};
    const careRemindersTable = {};
    const treePhotosTable = {};
    const state: { tree: Record<string, any> | null; updateSet: Record<string, any> | null } = {
      tree: null,
      updateSet: null,
    };

    const select = vi.fn(() => {
      const chain: Record<string, any> = {};
      chain.from = () => chain;
      chain.where = () => chain;
      chain.orderBy = () => chain;
      chain.limit = () => chain;
      chain.offset = () => chain;
      chain.then = (resolve: (rows: any[]) => unknown, reject?: (error: unknown) => unknown) =>
        Promise.resolve(state.tree ? [state.tree] : []).then(resolve, reject);
      return chain;
    });

    const transaction = vi.fn(
      async (callback: (tx: Record<string, any>) => Promise<unknown>) => {
        const tx = {
          select: () => {
            const chain: Record<string, any> = {};
            chain.from = () => chain;
            chain.where = () => chain;
            chain.for = async () => (state.tree ? [{ status: state.tree.status }] : []);
            return chain;
          },
          update: () => ({
            set: (values: Record<string, any>) => {
              state.updateSet = values;
              return {
                where: () => ({
                  returning: async () => {
                    if (!state.tree) return [];
                    state.tree = { ...state.tree, ...values };
                    return [state.tree];
                  },
                }),
              };
            },
          }),
          insert: () => ({
            values: async () => undefined,
          }),
        };
        return callback(tx);
      },
    );

    return {
      state,
      database: { select, transaction },
      treesTable,
      careLogsTable,
      careRemindersTable,
      treePhotosTable,
    };
  });

vi.mock("@workspace/db", () => ({
  db: database,
  treesTable,
  careLogsTable,
  careRemindersTable,
  treePhotosTable,
}));

vi.mock("drizzle-orm", async (importOriginal) => {
  const real = await importOriginal<typeof import("drizzle-orm")>();
  return {
    ...real,
    and: (...conditions: unknown[]) => conditions,
    eq: (column: unknown, value: unknown) => ({ column, value }),
    isNull: (column: unknown) => ({ column, isNull: true }),
  };
});

import app from "../../app";
import { getAuth } from "@clerk/express";

const USER_ID = "cover-position-user";
const TREE_ID = "aaaaaaaa-0000-0000-0000-000000000001";
const ENDPOINT = `/api/trees/${TREE_ID}`;

describe("tree cover position", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const now = new Date("2026-01-01T00:00:00.000Z");
    state.tree = {
      id: TREE_ID,
      userId: USER_ID,
      name: "Juniper",
      species: null,
      acquiredDate: null,
      archivedDate: null,
      archiveReason: null,
      archiveNotes: null,
      climate: null,
      foliage: null,
      style: null,
      stage: null,
      status: null,
      isDormant: false,
      dormantSince: null,
      tags: [],
      notes: null,
      photoUrl: "https://example.com/juniper.jpg",
      coverThumb: null,
      coverPosition: null,
      createdAt: now,
      updatedAt: now,
    };
    state.updateSet = null;
    vi.mocked(getAuth).mockReturnValue({ userId: USER_ID } as never);
  });

  it("saves a portrait frame with fit enabled and returns it from update, list, and single-tree endpoints", async () => {
    const position = { x: 0.25, y: 0.7, zoom: 1.4, frame: "portrait", fit: true };

    const updateResponse = await request(app)
      .patch(ENDPOINT)
      .send({ coverPosition: position });

    expect(updateResponse.status).toBe(200);
    expect(state.updateSet).toEqual({ coverPosition: position });
    expect(updateResponse.body.coverPosition).toEqual(position);

    const singleTreeResponse = await request(app).get(ENDPOINT);
    expect(singleTreeResponse.status).toBe(200);
    expect(singleTreeResponse.body.coverPosition).toEqual(position);

    const treeListResponse = await request(app).get("/api/trees");
    expect(treeListResponse.status).toBe(200);
    expect(treeListResponse.body[0].coverPosition).toEqual(position);
  });

  it("saves and returns positions that omit frame and fit without adding defaults", async () => {
    const position = { x: 0.4, y: 0.6, zoom: 1.2 };
    const response = await request(app)
      .patch(ENDPOINT)
      .send({ coverPosition: position });

    expect(response.status).toBe(200);
    expect(state.updateSet).toEqual({ coverPosition: position });
    expect(response.body.coverPosition).toEqual(position);
    expect(response.body.coverPosition).not.toHaveProperty("frame");
    expect(response.body.coverPosition).not.toHaveProperty("fit");

    const singleTreeResponse = await request(app).get(ENDPOINT);
    expect(singleTreeResponse.body.coverPosition).toEqual(position);
    const treeListResponse = await request(app).get("/api/trees");
    expect(treeListResponse.body[0].coverPosition).toEqual(position);
  });

  it("rejects cover frame values other than portrait and landscape", async () => {
    const response = await request(app)
      .patch(ENDPOINT)
      .send({ coverPosition: { x: 0.4, y: 0.6, zoom: 1.2, frame: "square" } });

    expect(response.status).toBe(400);
    expect(database.transaction).not.toHaveBeenCalled();
  });
});
