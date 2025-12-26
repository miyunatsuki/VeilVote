import { useMemo } from 'react';
import { useReadContract, useReadContracts } from 'wagmi';

import { Header } from './Header';
import { CreatePollForm } from './CreatePollForm';
import { PollCard, type PollView } from './PollCard';
import { CONTRACT_ABI, CONTRACT_ADDRESS } from '../config/contracts';
import '../styles/VoteApp.css';

function parsePoll(pollId: bigint, result: any): PollView | null {
  if (!result) return null;
  const meta = result[0];
  const optionsFixed = result[1] as string[];

  const creator = (meta?.creator ?? meta?.[0]) as string;

  const name = String(meta?.name ?? meta?.[1] ?? '');
  const startTime = Number(meta?.startTime ?? meta?.[2] ?? 0);
  const endTime = Number(meta?.endTime ?? meta?.[3] ?? 0);
  const optionCount = Number(meta?.optionCount ?? meta?.[4] ?? 0);
  const ended = Boolean(meta?.ended ?? meta?.[5] ?? false);

  return {
    pollId,
    creator,
    name,
    startTime,
    endTime,
    optionCount,
    ended,
    options: Array.isArray(optionsFixed) ? optionsFixed : [],
  };
}

export function VoteApp() {
  const isConfigured = true

  const { data: pollCount } = useReadContract({
    address: CONTRACT_ADDRESS as `0x${string}`,
    abi: CONTRACT_ABI,
    functionName: 'pollCount',
    query: { enabled: isConfigured },
  });

  const pollIds = useMemo(() => {
    const n = Number(pollCount ?? 0n);
    if (!Number.isFinite(n) || n <= 0) return [];
    return Array.from({ length: n }, (_, i) => BigInt(i + 1));
  }, [pollCount]);

  const { data: pollResults } = useReadContracts({
    contracts: pollIds.map((id) => ({
      address: CONTRACT_ADDRESS as `0x${string}`,
      abi: CONTRACT_ABI,
      functionName: 'getPoll',
      args: [id],
    })),
    query: { enabled: isConfigured && pollIds.length > 0 },
  });

  const polls = useMemo(() => {
    const out: PollView[] = [];
    for (let i = 0; i < pollIds.length; i++) {
      const res = pollResults?.[i];
      if (!res || res.status !== 'success') continue;
      const parsed = parsePoll(pollIds[i], res.result);
      if (parsed) out.push(parsed);
    }
    return out.sort((a, b) => (a.pollId > b.pollId ? -1 : 1));
  }, [pollIds, pollResults]);

  return (
    <div className="app-shell">
      <Header />

      <div className="banner" style={{ marginTop: '1rem' }}>
        <strong>Encrypted voting on Sepolia</strong>
        Votes are submitted as Zama-encrypted values, and tallies stay encrypted onchain until the poll is ended.
      </div>

      <div className="app-grid">
        <div className="panel">
          <h2 className="panel-title">Create poll</h2>
          <CreatePollForm />
        </div>

        <div className="panel" style={{ padding: 0, background: 'transparent', border: 'none', boxShadow: 'none' }}>
          <h2 className="panel-title" style={{ padding: '0 0.25rem' }}>
            Polls
          </h2>
          {!isConfigured && (
            <div className="panel" style={{ marginTop: '0.75rem' }}>
              <div className="muted">Deploy the contract to Sepolia and sync `frontend/src/config/contracts.ts`.</div>
            </div>
          )}
          {isConfigured && polls.length === 0 && (
            <div className="panel" style={{ marginTop: '0.75rem' }}>
              <div className="muted">No polls yet.</div>
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {polls.map((p) => (
              <PollCard key={p.pollId.toString()} poll={p} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

