import { type GetToolsParams, type ToolBase, type WalletClientBase, getTools } from "@goat-sdk/core";

import { type Tool, tool } from "ai";
import { z } from "zod";

export type GetOnChainToolsParams<TWalletClient extends WalletClientBase> = GetToolsParams<TWalletClient>;

export async function getOnChainTools<TWalletClient extends WalletClientBase>({
    wallet,
    plugins,
}: GetOnChainToolsParams<TWalletClient>) {
    const tools: ToolBase[] = await getTools<TWalletClient>({
        wallet,
        plugins,
    });

    // biome-ignore lint/suspicious/noExplicitAny: Tool generic types are complex and any provides necessary flexibility for dynamic tool creation
    const aiTools: Record<string, Tool<any, any>> = {};

    for (const t of tools) {
        aiTools[t.name] = tool({
            description: t.description,
            inputSchema: t.parameters,
            execute: async (arg: z.output<typeof t.parameters>) => {
                return await t.execute(arg);
            },
        });
    }

    return aiTools;
}
