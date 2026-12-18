/**
 * SVM-native Portal types, Borsh encoders and hashes.
 *
 * This module is the reference the hash-parity test locks against; any drift
 * in encoding surfaces there first.
 */

import { PublicKey } from "@solana/web3.js";
import * as borsh from "borsh";
import { keccak_256 } from "@noble/hashes/sha3";

// ── Types (mirror the Rust definitions) ───────────────────────────────────

export interface TokenAmount {
  token: PublicKey;
  amount: bigint;
}

export interface Reward {
  deadline: bigint;
  creator: PublicKey;
  prover: PublicKey;
  nativeAmount: bigint;
  tokens: TokenAmount[];
}

export interface Bucket {
  routeHash: Uint8Array; // 32 bytes
  rewardAmount: bigint;
}

export interface Call {
  target: Uint8Array; // 32 bytes
  data: Uint8Array;
}

export interface Route {
  salt: Uint8Array; // 32 bytes
  deadline: bigint;
  portal: Uint8Array; // 32 bytes
  nativeAmount: bigint;
  tokens: TokenAmount[];
  calls: Call[];
}

// ── Borsh schemas ────────────────────────────────────────────────────────

const TOKEN_AMOUNT_SCHEMA: borsh.Schema = {
  struct: { token: { array: { type: "u8", len: 32 } }, amount: "u64" },
};

const REWARD_SCHEMA: borsh.Schema = {
  struct: {
    deadline: "u64",
    creator: { array: { type: "u8", len: 32 } },
    prover: { array: { type: "u8", len: 32 } },
    nativeAmount: "u64",
    tokens: { array: { type: TOKEN_AMOUNT_SCHEMA } },
  },
};

const ROUTE_SCHEMA: borsh.Schema = {
  struct: {
    salt: { array: { type: "u8", len: 32 } },
    deadline: "u64",
    portal: { array: { type: "u8", len: 32 } },
    nativeAmount: "u64",
    tokens: { array: { type: TOKEN_AMOUNT_SCHEMA } },
    calls: {
      array: {
        type: {
          struct: {
            target: { array: { type: "u8", len: 32 } },
            data: { array: { type: "u8" } },
          },
        },
      },
    },
  },
};

// ── Serialization helpers ─────────────────────────────────────────────────

function rewardForBorsh(reward: Reward): unknown {
  return {
    deadline: reward.deadline,
    creator: reward.creator.toBytes(),
    prover: reward.prover.toBytes(),
    nativeAmount: reward.nativeAmount,
    tokens: reward.tokens.map((t) => ({
      token: t.token.toBytes(),
      amount: t.amount,
    })),
  };
}

export function encodeReward(reward: Reward): Uint8Array {
  return borsh.serialize(REWARD_SCHEMA, rewardForBorsh(reward));
}

export function encodeRoute(route: Route): Uint8Array {
  return borsh.serialize(ROUTE_SCHEMA, {
    salt: route.salt,
    deadline: route.deadline,
    portal: route.portal,
    nativeAmount: route.nativeAmount,
    tokens: route.tokens.map((t) => ({
      token: t.token.toBytes(),
      amount: t.amount,
    })),
    calls: route.calls.map((c) => ({ target: c.target, data: c.data })),
  });
}

// ── Hash helpers ──────────────────────────────────────────────────────────

function keccakBytes(buf: Uint8Array): Uint8Array {
  return keccak_256(buf);
}

/** Hash an SVM-native Reward. Matches `Reward::hash()` in the Rust Portal. */
export function hashReward(reward: Reward): Uint8Array {
  return keccakBytes(encodeReward(reward));
}

/** Hash an SVM-native Route. Matches `Route::hash()` in the Rust Portal. */
export function hashRoute(route: Route): Uint8Array {
  return keccakBytes(encodeRoute(route));
}

/**
 * `keccak(destination_be || route_hash || reward_hash)` — matches
 * `portal::types::intent_hash` regardless of destination encoding.
 */
export function computeIntentHash(
  destination: bigint,
  routeHash: Uint8Array,
  rewardHash: Uint8Array,
): Uint8Array {
  const destBe = Buffer.alloc(8);
  destBe.writeBigUInt64BE(destination);
  const out = new Uint8Array(72);
  out.set(destBe, 0);
  out.set(routeHash, 8);
  out.set(rewardHash, 40);
  return keccakBytes(out);
}
