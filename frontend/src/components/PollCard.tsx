import { useMemo, useState } from 'react';
import { Contract } from 'ethers';
import { useAccount, useReadContract } from 'wagmi';
import { useQueryClient } from '@tanstack/react-query';

import { CONTRACT_ABI, CONTRACT_ADDRESS } from '../config/contracts';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { formatUnix } from '../utils/time';
import '../styles/PollCard.css';

export type PollView = {
  pollId: bigint;
  creator: string;
  name: string;
  startTime: number;
  endTime: number;
  optionCount: number;
  ended: boolean;
  options: string[];
};

export function PollCard({ poll }: { poll: PollView }) {
  const queryClient = useQueryClient();
  const { address } = useAccount();
  const signerPromise = useEthersSigner();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState<'idle' | 'voting' | 'ending' | 'revealing'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [revealedCounts, setRevealedCounts] = useState<(bigint | null)[] | null>(null);

  const isConfigured = true

  const now = Math.floor(Date.now() / 1000);
  const status = useMemo(() => {
    if (poll.ended) return 'ended';
    if (now < poll.startTime) return 'upcoming';
    if (now >= poll.endTime) return 'closed';
    return 'active';
  }, [now, poll.ended, poll.endTime, poll.startTime]);

  const canEnd = !poll.ended && now >= poll.endTime;
  const canVote = status === 'active' && !poll.ended;

  const { data: hasVoted } = useReadContract({
    address: CONTRACT_ADDRESS as `0x${string}`,
    abi: CONTRACT_ABI,
    functionName: 'hasVoted',
    args: address ? [poll.pollId, address] : undefined,
    query: { enabled: isConfigured && !!address },
  });

  const { data: tallies } = useReadContract({
    address: CONTRACT_ADDRESS as `0x${string}`,
    abi: CONTRACT_ABI,
    functionName: 'getEncryptedTallies',
    args: [poll.pollId],
    query: { enabled: isConfigured },
  });

  const statusLabel = status === 'active' ? 'Active' : status === 'upcoming' ? 'Upcoming' : poll.ended ? 'Ended' : 'Closed';
  const pillClass =
    status === 'active' ? 'pill pill-active' : status === 'upcoming' ? 'pill pill-upcoming' : poll.ended ? 'pill pill-ended' : 'pill';

  const onVote = async () => {
    setError(null);
    setSuccess(null);
    setRevealedCounts(null);

    if (!isConfigured) {
      setError('Contract address is not configured yet.');
      return;
    }
    if (!address || !signerPromise) {
      setError('Connect your wallet to vote.');
      return;
    }
    if (!instance) {
      setError(zamaError ?? (zamaLoading ? 'Initializing encryption service…' : 'Encryption service unavailable.'));
      return;
    }
    if (!canVote) {
      setError('Voting is not open for this poll.');
      return;
    }
    if (hasVoted) {
      setError('You already voted.');
      return;
    }

    setBusy('voting');
    try {
      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');

      const encryptedInput = await instance
        .createEncryptedInput(CONTRACT_ADDRESS, address)
        .add8(BigInt(selected))
        .encrypt();

      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.vote(poll.pollId, encryptedInput.handles[0], encryptedInput.inputProof);
      await tx.wait();

      setSuccess('Vote submitted.');
      await queryClient.invalidateQueries();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Failed to vote.');
    } finally {
      setBusy('idle');
    }
  };

  const onEnd = async () => {
    setError(null);
    setSuccess(null);
    setRevealedCounts(null);

    if (!isConfigured) {
      setError('Contract address is not configured yet.');
      return;
    }
    if (!address || !signerPromise) {
      setError('Connect your wallet to end a poll.');
      return;
    }
    if (!canEnd) {
      setError('Poll cannot be ended yet.');
      return;
    }

    setBusy('ending');
    try {
      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.endPoll(poll.pollId);
      await tx.wait();

      setSuccess('Poll ended. Results are now publicly decryptable.');
      await queryClient.invalidateQueries();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Failed to end poll.');
    } finally {
      setBusy('idle');
    }
  };

  const onReveal = async () => {
    setError(null);
    setSuccess(null);

    if (!instance) {
      setError(zamaError ?? (zamaLoading ? 'Initializing decryption service…' : 'Decryption service unavailable.'));
      return;
    }
    if (!poll.ended) {
      setError('End the poll first.');
      return;
    }
    if (!tallies) {
      setError('Encrypted tallies not loaded yet.');
      return;
    }

    setBusy('revealing');
    try {
      const handles = (tallies as readonly string[]).slice(0, poll.optionCount);
      const decrypted = await instance.publicDecrypt(handles);

      const counts = handles.map((h) => {
        const v = decrypted.clearValues[h];
        if (typeof v === 'bigint') return v;
        if (typeof v === 'number') return BigInt(v);
        if (typeof v === 'string' && v.match(/^[0-9]+$/)) return BigInt(v);
        return null;
      });

      setRevealedCounts(counts);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Failed to decrypt results.');
    } finally {
      setBusy('idle');
    }
  };

  return (
    <div className="panel poll-card">
      <div className="poll-header">
        <h3 className="poll-title">{poll.name}</h3>
        <span className={pillClass}>{statusLabel}</span>
      </div>

      <div className="poll-meta">
        <div>Start: {formatUnix(poll.startTime)}</div>
        <div>End: {formatUnix(poll.endTime)}</div>
        <div>Options: {poll.optionCount}</div>
        <div>Poll ID: {poll.pollId.toString()}</div>
      </div>

      <div className="options">
        {poll.options.slice(0, poll.optionCount).map((opt, idx) => (
          <div className="option" key={idx}>
            <div>
              <strong>{opt}</strong> <small>(index {idx})</small>
            </div>
            {poll.ended && revealedCounts?.[idx] != null && <div>{String(revealedCounts[idx])}</div>}
          </div>
        ))}
      </div>

      {canVote && (
        <div className="vote-box">
          <div style={{ fontWeight: 600, color: '#111827' }}>
            {hasVoted ? 'You already voted.' : 'Cast your encrypted vote'}
          </div>
          {poll.options.slice(0, poll.optionCount).map((opt, idx) => (
            <label className="radio" key={idx}>
              <input
                type="radio"
                name={`poll-${poll.pollId.toString()}`}
                checked={selected === idx}
                onChange={() => setSelected(idx)}
              />
              {opt}
            </label>
          ))}
          <div className="actions">
            <button className="btn btn-primary" onClick={onVote} disabled={busy !== 'idle' || !!hasVoted}>
              {busy === 'voting' ? 'Submitting…' : 'Vote'}
            </button>
          </div>
        </div>
      )}

      <div className="actions">
        {canEnd && (
          <button className="btn btn-secondary" onClick={onEnd} disabled={busy !== 'idle'}>
            {busy === 'ending' ? 'Ending…' : 'End poll'}
          </button>
        )}
        {poll.ended && (
          <button className="btn btn-primary" onClick={onReveal} disabled={busy !== 'idle' || zamaLoading}>
            {busy === 'revealing' ? 'Decrypting…' : 'Reveal results'}
          </button>
        )}
      </div>

      {tallies && (
        <div className="result-grid">
          <div style={{ fontWeight: 600, color: '#111827' }}>Encrypted tallies (handles)</div>
          {poll.options.slice(0, poll.optionCount).map((_, idx) => (
            <div key={idx} style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace', fontSize: '0.8rem' }}>
              {(tallies as readonly string[])[idx]}
            </div>
          ))}
        </div>
      )}

      {error && <p className="error">{error}</p>}
      {success && <p className="success">{success}</p>}
    </div>
  );
}

