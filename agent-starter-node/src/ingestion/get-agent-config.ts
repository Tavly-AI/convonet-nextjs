import type { JobContext } from "@livekit/agents";
import type { AgentSessionAgent } from "../../../app/agents/_lib/session-storage/agent-session.ts"

import type { Session_agent_JobMetadata } from "../../../app/agents/_lib/session-storage/session_agent_job_metadata.ts";

export type RuntimeAgentConfig = Pick<AgentSessionAgent, "channel" | "config" | "llmConfig" | "name"> & { id: NonNullable<AgentSessionAgent["id"]>; workspace?: { globalWebhookUrl: string | null }; }

export function getAgentIdFromJob(ctx: JobContext): string {
  const simulationAgentId = checkForSimulationAgent(ctx);
  if (simulationAgentId) return simulationAgentId;

  if (!ctx.job.metadata) { throw new Error("Job metadata is missing"); }

  const metadata = JSON.parse(ctx.job.metadata) as Session_agent_JobMetadata;
  if (!metadata.agentId) { throw new Error("agentId is missing from job metadata"); }

  return metadata.agentId;
}


export async function getAgentConfig(agentId: string, ctx?: JobContext) {
  const baseUrl = process.env.NEXTJS_APP_URL ?? "http://localhost:3000";

  const response = await fetch(`${baseUrl}/api/agent/list-config?agentId=${encodeURIComponent(agentId)}`);
  if (!response.ok) { const body = await response.text(); throw new Error(`Failed to fetch agent config (${response.status}): ${body}`); }

  const agent = (await response.json()) as RuntimeAgentConfig
  return ctx ? resolveDynamicVariables(agent, ctx) : agent;
}


function checkForSimulationAgent(ctx: JobContext): string | undefined {
  const simulation = ctx.simulationContext();
  if (!simulation) return;

  const agentId = simulation.userdata()?.agentId;
  if (typeof agentId !== "string" || !agentId.trim()) { throw new Error("agentId is missing from simulation userdata"); }
  return agentId.trim();
}


export function resolveDynamicVariables(agent: RuntimeAgentConfig, ctx: JobContext): RuntimeAgentConfig {
  const simulation = ctx.simulationContext();
  const metadata = (simulation ? simulation.userdata() : JSON.parse(ctx.job.metadata || "{}")) as Partial<Session_agent_JobMetadata>;
  const variables = metadata.session_dynamic_variables ?? {};

  function replaceVariables(value: unknown): unknown {
    if (typeof value === "string") {
      return value.replace(/\{\{([^{}]+)\}\}/g, (placeholder, key: string) => {
        const name = key.trim();
        return Object.hasOwn(variables, name) ? (variables[name] ?? placeholder) : placeholder;
      });
    }

    if (Array.isArray(value)) { return value.map(replaceVariables); }

    if (value !== null && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceVariables(item)]),);
    }

    return value;
  }

  // resolve only agentConfig
  const { workspace, ...agentConfig } = agent;
  const resolved = replaceVariables(agentConfig) as Omit<RuntimeAgentConfig, "workspace">;
  return workspace === undefined ? resolved : { ...resolved, workspace };
}
