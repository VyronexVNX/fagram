import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowUpFromLine, Check, Copy, ExternalLink, Loader2, RefreshCw, ShieldCheck, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const BSC_CHAIN_ID = "0x38";
const BSC_RPC_URL = "https://bsc-dataseed.binance.org/";
const INFURA_API_KEY = import.meta.env.VITE_INFURA_BSC_API_KEY?.trim();
const INFURA_RPC_URL = INFURA_API_KEY
  ? `https://bsc-mainnet.infura.io/v3/${encodeURIComponent(INFURA_API_KEY)}`
  : null;
const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;
const WEI_PER_BNB = 10n ** 18n;

type EthereumProvider = {
  request: (request: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
};

declare global {
  interface Window { ethereum?: EthereumProvider }
}

function formatBnb(balanceHex?: string) {
  if (!balanceHex) return "0";
  try {
    const wei = BigInt(balanceHex);
    const whole = wei / WEI_PER_BNB;
    const fraction = (wei % WEI_PER_BNB).toString().padStart(18, "0").slice(0, 6).replace(/0+$/, "");
    return `${whole.toLocaleString()}${fraction ? `.${fraction}` : ""}`;
  } catch {
    return "0";
  }
}

function amountToHexWei(value: string) {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,18})?$/.test(normalized)) throw new Error("Enter a positive amount with no more than 18 decimal places.");
  const [whole, fraction = ""] = normalized.split(".");
  const wei = BigInt(whole) * WEI_PER_BNB + BigInt(fraction.padEnd(18, "0") || "0");
  if (wei <= 0n) throw new Error("Amount must be greater than zero.");
  return `0x${wei.toString(16)}`;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The wallet request could not be completed.";
}

async function getBscBalance(address: string) {
  if (!INFURA_RPC_URL) throw new Error("BSC balance service is not configured. Add VITE_INFURA_BSC_API_KEY to the deployment environment and rebuild.");
  const response = await fetch(INFURA_RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getBalance", params: [address, "latest"] }),
  });
  if (!response.ok) throw new Error("Infura could not load the BNB Smart Chain balance.");
  const payload = await response.json();
  if (payload.error) throw new Error(payload.error.message || "Infura could not load the BNB Smart Chain balance.");
  if (typeof payload.result !== "string" || !/^0x[\da-f]+$/i.test(payload.result)) throw new Error("The BSC RPC returned an invalid balance.");
  return payload.result as string;
}

export function WalletPage({ preview = false }: { preview?: boolean } = {}) {
  if (preview) return <WalletPreview />;
  return <ConnectedWalletPage />;
}

function ConnectedWalletPage() {
  const queryClient = useQueryClient();
  const [account, setAccount] = useState<string | null>(null);
  const [chainId, setChainId] = useState<string | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [lastTransaction, setLastTransaction] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const provider = typeof window === "undefined" ? undefined : window.ethereum;
  const isBsc = chainId === BSC_CHAIN_ID || chainId === "56";

  const balanceQuery = useQuery({
    queryKey: ["bsc-wallet", "balance", account],
    enabled: Boolean(account && isBsc),
    queryFn: () => getBscBalance(account!),
    staleTime: 15_000,
  });

  useEffect(() => {
    if (!provider) return;
    let mounted = true;
    void Promise.all([
      provider.request({ method: "eth_accounts" }),
      provider.request({ method: "eth_chainId" }),
    ]).then(([accounts, chain]) => {
      if (!mounted) return;
      setAccount(Array.isArray(accounts) && typeof accounts[0] === "string" ? accounts[0] : null);
      setChainId(typeof chain === "string" ? chain.toLowerCase() : null);
    }).catch(() => undefined);

    const onAccountsChanged = (accounts: unknown) => {
      setAccount(Array.isArray(accounts) && typeof accounts[0] === "string" ? accounts[0] : null);
      void queryClient.invalidateQueries({ queryKey: ["bsc-wallet"] });
    };
    const onChainChanged = (chain: unknown) => {
      setChainId(typeof chain === "string" ? chain.toLowerCase() : null);
      void queryClient.invalidateQueries({ queryKey: ["bsc-wallet"] });
    };
    provider.on?.("accountsChanged", onAccountsChanged);
    provider.on?.("chainChanged", onChainChanged);
    return () => {
      mounted = false;
      provider.removeListener?.("accountsChanged", onAccountsChanged);
      provider.removeListener?.("chainChanged", onChainChanged);
    };
  }, [provider, queryClient]);

  const connectMutation = useMutation({
    mutationFn: async () => {
      if (!provider) throw new Error("Install an EVM wallet such as MetaMask to continue.");
      const accounts = await provider.request({ method: "eth_requestAccounts" });
      if (!Array.isArray(accounts) || typeof accounts[0] !== "string") throw new Error("No wallet account was selected.");
      return accounts[0] as string;
    },
    onSuccess: (connectedAccount) => {
      setAccount(connectedAccount);
      toast.success("Wallet connected.");
      void queryClient.invalidateQueries({ queryKey: ["bsc-wallet"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const networkMutation = useMutation({
    mutationFn: async () => {
      if (!provider) throw new Error("No browser wallet was detected.");
      try {
        await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: BSC_CHAIN_ID }] });
      } catch (error) {
        const code = typeof error === "object" && error !== null && "code" in error ? (error as { code: unknown }).code : null;
        if (code !== 4902) throw error;
        await provider.request({
          method: "wallet_addEthereumChain",
          params: [{ chainId: BSC_CHAIN_ID, chainName: "BNB Smart Chain", nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 }, rpcUrls: [BSC_RPC_URL], blockExplorerUrls: ["https://bscscan.com"] }],
        });
      }
      const chain = await provider.request({ method: "eth_chainId" });
      return typeof chain === "string" ? chain.toLowerCase() : BSC_CHAIN_ID;
    },
    onSuccess: (chain) => {
      setChainId(chain);
      void queryClient.invalidateQueries({ queryKey: ["bsc-wallet"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const sendMutation = useMutation({
    mutationFn: async (request: { to: string; amount: string }) => {
      if (!provider || !account) throw new Error("Connect your wallet before sending.");
      if (!isBsc) throw new Error("Switch your wallet to BNB Smart Chain before sending.");
      const to = request.to.trim();
      if (!ADDRESS_PATTERN.test(to)) throw new Error("Enter a valid EVM address.");
      const hash = await provider.request({ method: "eth_sendTransaction", params: [{ from: account, to, value: amountToHexWei(request.amount) }] });
      if (typeof hash !== "string") throw new Error("The wallet did not return a transaction hash.");
      return hash;
    },
    onSuccess: (hash) => {
      setLastTransaction(hash);
      setRecipient("");
      setAmount("");
      setFormError(null);
      setSendOpen(false);
      toast.success("Transaction submitted. Check its status on BscScan.");
      void queryClient.invalidateQueries({ queryKey: ["bsc-wallet", "balance"] });
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  async function copyAddress() {
    if (!account || !navigator.clipboard) return toast.error("Copy is not available in this browser.");
    try {
      await navigator.clipboard.writeText(account);
      setCopied(true);
      toast.success("Wallet address copied.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch { toast.error("Could not copy the wallet address."); }
  }

  function submitSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    sendMutation.mutate({ to: recipient, amount });
  }

  return (
    <div className="scrollbar-hide h-full min-h-0 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 pb-8 sm:p-8">
        <header>
          <p className="text-sm font-medium text-primary">Self-custody · BNB Smart Chain</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Wallet</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Connect your own EVM wallet to view your live BNB balance and send or receive on BNB Smart Chain.</p>
        </header>

        {!INFURA_API_KEY && <Alert variant="destructive"><AlertTitle>Balance RPC is not configured</AlertTitle><AlertDescription>Add VITE_INFURA_BSC_API_KEY to your deployment environment and rebuild. Never commit the API key to the repository.</AlertDescription></Alert>}

        {!provider ? (
          <Card className="rounded-3xl border-border/70 shadow-sm">
            <CardHeader><div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Wallet aria-hidden="true" /></div><CardTitle className="text-xl">Connect a browser wallet</CardTitle><CardDescription>Install MetaMask or another EVM-compatible wallet. Fagram never handles your keys or recovery phrase.</CardDescription></CardHeader>
            <CardContent><Button asChild variant="outline"><a href="https://metamask.io/download/" target="_blank" rel="noopener noreferrer">Get MetaMask <ExternalLink aria-hidden="true" /></a></Button></CardContent>
          </Card>
        ) : !account ? (
          <Card className="rounded-3xl border-border/70 shadow-sm">
            <CardHeader><div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Wallet aria-hidden="true" /></div><CardTitle className="text-xl">Connect your wallet</CardTitle><CardDescription>Approve the connection in your wallet. Your private key and recovery phrase stay with your wallet.</CardDescription></CardHeader>
            <CardContent><Button onClick={() => connectMutation.mutate()} disabled={connectMutation.isPending}>{connectMutation.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Wallet aria-hidden="true" />} Connect wallet</Button></CardContent>
          </Card>
        ) : (
          <>
            <section className="relative overflow-hidden rounded-3xl bg-primary p-6 text-primary-foreground shadow-lg sm:p-8" aria-label="BSC wallet balance">
              <div className="pointer-events-none absolute -right-12 -top-16 size-56 rounded-full border border-primary-foreground/15" aria-hidden="true" />
              <div className="relative flex flex-wrap items-start justify-between gap-5">
                <div><p className="text-sm font-medium text-primary-foreground/80">BNB balance</p><p className="mt-3 font-display text-4xl font-semibold tracking-tight" aria-live="polite">{!isBsc ? "Switch network" : balanceQuery.isLoading ? "Loading…" : `${formatBnb(balanceQuery.data)} BNB`}</p><p className="mt-2 text-sm text-primary-foreground/80">BNB Smart Chain · Mainnet</p></div>
                <Button type="button" variant="ghost" size="icon" className="text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground" aria-label="Refresh balance" onClick={() => void balanceQuery.refetch()}><RefreshCw aria-hidden="true" /></Button>
              </div>
              <div className="relative mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary-foreground/20 bg-primary-foreground/10 px-4 py-3 backdrop-blur-sm"><div className="min-w-0"><p className="text-xs text-primary-foreground/70">Connected address</p><code className="mt-1 block truncate text-sm font-medium">{account}</code></div><Button type="button" variant="ghost" size="sm" className="shrink-0 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground" onClick={copyAddress}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} Copy</Button></div>
            </section>

            {!isBsc && <Alert><AlertTitle>Wrong network</AlertTitle><AlertDescription className="flex flex-wrap items-center justify-between gap-3"><span>Switch your wallet to BNB Smart Chain to see your balance and send BNB.</span><Button size="sm" onClick={() => networkMutation.mutate()} disabled={networkMutation.isPending}>{networkMutation.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}Switch to BSC</Button></AlertDescription></Alert>}
            {balanceQuery.isError && <Alert variant="destructive"><AlertTitle>Could not load BNB balance</AlertTitle><AlertDescription>{errorMessage(balanceQuery.error)}</AlertDescription></Alert>}

            <section className="grid gap-4 sm:grid-cols-2" aria-label="Wallet actions">
              <Card className="rounded-3xl border-border/70 shadow-sm"><CardHeader><div className="mb-2 flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary"><ArrowUpFromLine aria-hidden="true" /></div><CardTitle className="text-lg">Send BNB</CardTitle><CardDescription>Send native BNB on BNB Smart Chain. Your wallet reviews and signs the transaction.</CardDescription></CardHeader><CardContent><Button className="w-full" disabled={!isBsc} onClick={() => setSendOpen(true)}><ArrowUpFromLine aria-hidden="true" />Send funds</Button></CardContent></Card>
              <Card className="rounded-3xl border-border/70 shadow-sm"><CardHeader><div className="mb-2 flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary"><ArrowDownToLine aria-hidden="true" /></div><CardTitle className="text-lg">Receive</CardTitle><CardDescription>Share your public address to receive BNB or BSC-compatible tokens.</CardDescription></CardHeader><CardContent><Button variant="outline" className="w-full" onClick={() => setReceiveOpen(true)}><ArrowDownToLine aria-hidden="true" />Show address</Button></CardContent></Card>
            </section>

            {lastTransaction && <Card className="rounded-3xl border-border/70 shadow-sm"><CardHeader><CardTitle className="text-base">Latest transaction</CardTitle><CardDescription>Your wallet accepted the request. Confirm its status on BscScan.</CardDescription></CardHeader><CardContent className="flex flex-wrap items-center justify-between gap-3"><code className="max-w-full truncate text-xs text-muted-foreground">{lastTransaction}</code><Button asChild variant="ghost" size="sm"><a href={`https://bscscan.com/tx/${encodeURIComponent(lastTransaction)}`} target="_blank" rel="noopener noreferrer">View on BscScan <ExternalLink aria-hidden="true" /></a></Button></CardContent></Card>}
          </>
        )}

        <Alert className="border-primary/20 bg-primary/5"><ShieldCheck aria-hidden="true" /><AlertTitle>Self-custody protection</AlertTitle><AlertDescription>Fagram never asks for or stores your private key or recovery phrase. Verify the network, recipient, amount, and fee in your wallet before approving. The Infura key is a public client-side project identifier; restrict its origin and usage in the Infura dashboard.</AlertDescription></Alert>
      </div>

      <Dialog open={sendOpen} onOpenChange={(open) => { setSendOpen(open); if (!open) setFormError(null); }}><DialogContent><DialogHeader><DialogTitle>Send BNB</DialogTitle><DialogDescription>Review the recipient and amount. Your wallet will show the final transaction and network fee.</DialogDescription></DialogHeader><form onSubmit={submitSend} className="flex flex-col gap-4"><div className="flex flex-col gap-2"><label htmlFor="wallet-recipient" className="text-sm font-medium">Recipient address</label><Input id="wallet-recipient" autoComplete="off" placeholder="0x…" value={recipient} onChange={(event) => setRecipient(event.target.value)} aria-invalid={Boolean(formError && !ADDRESS_PATTERN.test(recipient.trim()))} required /></div><div className="flex flex-col gap-2"><label htmlFor="wallet-amount" className="text-sm font-medium">Amount (BNB)</label><Input id="wallet-amount" type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} aria-invalid={Boolean(formError)} required /><p className="text-xs text-muted-foreground">Up to 18 decimal places. Fees are set by your wallet.</p></div>{formError && <Alert variant="destructive"><AlertTitle>Transaction not submitted</AlertTitle><AlertDescription>{formError}</AlertDescription></Alert>}<DialogFooter className="gap-2"><Button type="button" variant="outline" onClick={() => setSendOpen(false)}>Cancel</Button><Button type="submit" disabled={sendMutation.isPending}>{sendMutation.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ArrowUpFromLine aria-hidden="true" />}Continue to wallet</Button></DialogFooter></form></DialogContent></Dialog>
      <Dialog open={receiveOpen} onOpenChange={setReceiveOpen}><DialogContent><DialogHeader><DialogTitle>Receive funds</DialogTitle><DialogDescription>Only share this address for assets on BNB Smart Chain.</DialogDescription></DialogHeader><div className="rounded-2xl bg-muted p-4"><p className="text-xs font-medium text-muted-foreground">Public wallet address</p><code className="mt-2 block break-all text-sm">{account}</code></div><Alert><ShieldCheck aria-hidden="true" /><AlertDescription>Sending assets on a different network may result in permanent loss.</AlertDescription></Alert><DialogFooter><Button type="button" onClick={copyAddress}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}Copy address</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}

function WalletPreview() {
  return <div className="scrollbar-hide h-full min-h-0 overflow-y-auto"><div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 pb-8 sm:p-8"><header><p className="text-sm font-medium text-primary">Self-custody</p><h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Wallet</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Connect an EVM wallet in the signed-in app to view live BNB Smart Chain balances and manage transactions.</p></header><Alert className="border-primary/20 bg-primary/5"><ShieldCheck aria-hidden="true" /><AlertTitle>Preview only</AlertTitle><AlertDescription>This preview does not connect to a wallet or show a real balance.</AlertDescription></Alert><Card className="rounded-3xl border-border/70 shadow-sm"><CardHeader><Badge className="w-fit">BNB Smart Chain · Mainnet</Badge><CardTitle className="text-xl">Your wallet, your keys</CardTitle><CardDescription>Connect an EVM wallet to see your BNB balance and send or receive funds.</CardDescription></CardHeader><CardContent className="flex gap-3"><Button disabled><Wallet aria-hidden="true" />Connect wallet</Button></CardContent></Card></div></div>;
}
