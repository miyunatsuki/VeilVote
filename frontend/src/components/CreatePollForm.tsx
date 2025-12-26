import { useMemo, useState } from 'react';
import { useAccount } from 'wagmi';
import { Contract } from 'ethers';
import { useQueryClient } from '@tanstack/react-query';

import { useEthersSigner } from '../hooks/useEthersSigner';
import { CONTRACT_ABI, CONTRACT_ADDRESS } from '../config/contracts';
import { localDateTimeInputValueToUnix, unixToLocalDateTimeInputValue } from '../utils/time';
import '../styles/CreatePollForm.css';

export function CreatePollForm() {
  const queryClient = useQueryClient();
  const { address } = useAccount();
  const signerPromise = useEthersSigner();

  const now = Math.floor(Date.now() / 1000);
  const defaultStart = useMemo(() => unixToLocalDateTimeInputValue(now + 60), [now]);
  const defaultEnd = useMemo(() => unixToLocalDateTimeInputValue(now + 3600), [now]);

  const [name, setName] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [start, setStart] = useState(defaultStart);
  const [end, setEnd] = useState(defaultEnd);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isConfigured = true

  const updateOption = (index: number, value: string) => {
    setOptions((prev) => prev.map((v, i) => (i === index ? value : v)));
  };

  const addOption = () => {
    setOptions((prev) => (prev.length >= 4 ? prev : [...prev, '']));
  };

  const removeOption = (index: number) => {
    setOptions((prev) => (prev.length <= 2 ? prev : prev.filter((_, i) => i !== index)));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!isConfigured) {
      setError('Contract address is not configured yet.');
      return;
    }
    if (!address || !signerPromise) {
      setError('Connect your wallet to create a poll.');
      return;
    }

    const cleanedOptions = options.map((o) => o.trim()).filter((o) => o.length > 0);
    if (name.trim().length === 0) {
      setError('Poll name is required.');
      return;
    }
    if (cleanedOptions.length < 2 || cleanedOptions.length > 4) {
      setError('Provide 2 to 4 options.');
      return;
    }

    const startTime = localDateTimeInputValueToUnix(start);
    const endTime = localDateTimeInputValueToUnix(end);
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || startTime >= endTime) {
      setError('Start time must be before end time.');
      return;
    }
    if (endTime <= Math.floor(Date.now() / 1000)) {
      setError('End time must be in the future.');
      return;
    }

    setIsSubmitting(true);
    try {
      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');

      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.createPoll(name.trim(), cleanedOptions, startTime, endTime);
      await tx.wait();

      setSuccess('Poll created.');
      setName('');
      setOptions(['', '']);
      setStart(defaultStart);
      setEnd(defaultEnd);

      await queryClient.invalidateQueries();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Failed to create poll.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className="form" onSubmit={onSubmit}>
      {!isConfigured && (
        <div className="hint">
          Contract is not deployed yet. Deploy to Sepolia, then re-sync `frontend/src/config/contracts.ts` from `deployments/sepolia/VeilVote.json`.
        </div>
      )}

      <div className="field">
        <div className="label">Poll name</div>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Favorite color" />
      </div>

      <div className="field">
        <div className="label">Options (2–4)</div>
        {options.map((opt, idx) => (
          <div className="option-row" key={idx}>
            <input
              className="input"
              value={opt}
              onChange={(e) => updateOption(idx, e.target.value)}
              placeholder={`Option ${idx + 1}`}
            />
            <button type="button" className="btn btn-danger" onClick={() => removeOption(idx)} disabled={options.length <= 2}>
              Remove
            </button>
          </div>
        ))}
        <div className="button-row">
          <button type="button" className="btn" onClick={addOption} disabled={options.length >= 4}>
            Add option
          </button>
        </div>
      </div>

      <div className="row">
        <div className="field">
          <div className="label">Start</div>
          <input className="input" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div className="field">
          <div className="label">End</div>
          <input className="input" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>

      {error && <p className="hint" style={{ color: '#b91c1c' }}>{error}</p>}
      {success && <p className="hint" style={{ color: '#047857' }}>{success}</p>}

      <button className="btn btn-primary" type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Creating…' : 'Create poll'}
      </button>
    </form>
  );
}

