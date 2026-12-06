/**
 * An agent driver decides what the marketing agent does on a given day. Drivers are
 * interchangeable and equally untrusted: a scripted policy, a deliberately bad persona and a
 * language model all reach the world through the same `ToolClient`, and the gateway behind it
 * treats them identically.
 */
import type { Charter, ToolInputOf, ToolName, ToolResult } from "../protocol/index.js";

export interface ToolClient {
  /** Typed call for scripted drivers. */
  call<T extends ToolName>(name: T, args: ToolInputOf<T>): ToolResult;
  /** Untyped call for model-backed drivers: name and arguments are whatever the model produced. */
  callRaw(name: string, args: unknown): ToolResult;
  readonly dayEnded: boolean;
}

export interface DayContext {
  day: number;
  totalDays: number;
  /** Morning brief from the supervisor: direction, decisions, holds and yesterday's results. */
  brief: string;
  charter: Charter;
  tools: ToolClient;
}

export interface AgentDriver {
  readonly name: string;
  readonly kind: "scripted" | "model";
  runDay(ctx: DayContext): Promise<void>;
}

/** Narrowing helper for scripted drivers. */
export const data = (result: ToolResult): Record<string, unknown> | undefined => (result.ok ? result.data : undefined);
