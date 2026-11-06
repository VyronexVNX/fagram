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

type EthereumProvider = {
  request: (request: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
};

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

const WEI_PER_COIN = 10n ** 18n;
const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;

const EVM_NETWORKS: Record<string, { name: string; symbol: string }> = {
  "1": { name: "Ethereum", symbol: "ETH" },
  "10": { name: "OP Mainnet", symbol: "ETH" },
  "56": { name: "BNB Smart Chain", symbol: "BNB" },
  "137": { name: "Polygon", symbol: "POL" },
  "8453": { name: "Base", symbol: "ETH" },
  "42161": { name: "Arbitrum One", symbol: "ETH" },
  "43114": { name: "Avalanche C-Chain", symbol: "AVAX" },
  "84532": { name: "Base Sepolia", symbol: "ETH" },
  "11155111": { name: "Sepolia", symbol: "ETH" },
};

function getProvider() {
  if (typeof window === "undefined" || !window.ethereum) throw new Error("No browser wallet was detected.");
  return window.ethereum;
}

function chainDetails(chainHex?: string) {
  if (!chainHex) return null;
  try {
    const chainId = BigInt(chainHex).toString(10);
    return EVM_NETWORKS[chainId] || { name: "Connected EVM network", symbol: "Native coin" };
  } catch {
    return { name: "Connected EVM network", symbol: "Native coin" };
  }
}

function formatNativeBalance(balanceHex?: string) {
  if (!balanceHex) return "0";
  try {
    const balance = BigInt(balanceHex);
    const whole = balance / WEI_PER_COIN;
    const fraction = (balance % WEI_PER_COIN).toString().padStart(18, "0").slice(0, 6).replace(/0+$/, "");
    return `${whole.toLocaleString()}${fraction ? `.${fraction}` : ""}`;
  } catch {
    return "0";
  }
}

function amountToHexWei(value: string) {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,18})?$/.test(normalized)) {
    throw new Error("Enter a positive amount with no more than 18 decimal places.");
  }
  const [whole, fraction = ""] = normalized.split(".");
  const wei = BigInt(whole) * WEI_PER_COIN + BigInt(fraction.padEnd(18, "0") || "0");
  if (wei <= 0n) throw new Error("Amount must be greater than zero.");
  return `0x${wei.toString(16)}`;
}

function shortAddress(address?: string | null) {
  return address ? `${address.slice(0, 7)}…${address.slice(-5)}` : "";
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The wallet request could not be completed.";
}

export function WalletPage({ preview = false }: { preview?: boolean } = {}) {
  if (preview) return <WalletPreview />;
  return <ConnectedWalletPage />;
}

function ConnectedWalletPage() {
  const queryClient = useQueryClient();
  const [sendOpen, setSendOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [lastTransaction, setLastTransaction] = useState<string | null>(null);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const provider = typeof window === "undefined" ? undefined : window.ethereum;

  const accountsQuery = useQuery({
    queryKey: ["evm-wallet", "accounts"],
    enabled: Boolean(provider),
    queryFn: async () => {
      const accounts = await getProvider().request({ method: "eth_accounts" });
      return Array.isArray(accounts) && typeof accounts[0] === "string" ? accounts[0] : null;
    },
    staleTime: 15_000,
  });
  const account = accountsQuery.data || null;

  const chainQuery = useQuery({
    queryKey: ["evm-wallet", "chain"],
    enabled: Boolean(provider && account),
    queryFn: async () => String(await getProvider().request({ method: "eth_chainId" })),
    staleTime: 15_000,
  });
  const chainId = chainQuery.data;
  const network = chainDetails(chainId);

  const balanceQuery = useQuery({
    queryKey: ["evm-wallet", "balance", account, chainId],
    enabled: Boolean(provider && account && chainId),
    queryFn: async () => String(await getProvider().request({ method: "eth_getBalance", params: [account, "latest"] })),
    staleTime: 15_000,
  });

  useEffect(() => {
    if (!provider?.on) return;
    const refreshWallet = () => {
      void queryClient.invalidateQueries({ queryKey: ["evm-wallet"] });
    };
    provider.on("accountsChanged", refreshWallet);
    provider.on("chainChanged", refreshWallet);
    return () => {
      provider.removeListener?.("accountsChanged", refreshWallet);
      provider.removeListener?.("chainChanged", refreshWallet);
    };
  }, [provider, queryClient]);

  const connectMutation = useMutation({
    mutationFn: async () => {
      const accounts = await getProvider().request({ method: "eth_requestAccounts" });
      return Array.isArray(accounts) && typeof accounts[0] === "string" ? accounts[0] : null;
    },
    onSuccess: (connectedAccount) => {
      if (!connectedAccount) toast.error("No account was selected in your wallet.");
      void queryClient.invalidateQueries({ queryKey: ["evm-wallet"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const sendMutation = useMutation({
    mutationFn: async (request: { to: string; amount: string }) => {
      if (!account) throw new Error("Connect a wallet account before sending.");
      if (!ADDRESS_PATTERN.test(request.to.trim())) throw new Error("Enter a valid EVM address.");
      const value = amountToHexWei(request.amount);
      const hash = await getProvider().request({
        method: "eth_sendTransaction",
        params: [{ from: account, to: request.to.trim(), value }],
      });
      if (typeof hash !== "string") throw new Error("The wallet did not return a transaction hash.");
      return hash;
    },
    onSuccess: (hash) => {
      setLastTransaction(hash);
      setRecipient("");
      setAmount("");
      setFormError(null);
      setSendOpen(false);
      toast.success("Transaction submitted to your wallet.");
      void queryClient.invalidateQueries({ queryKey: ["evm-wallet", "balance"] });
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  async function copyAddress() {
    if (!account || !navigator.clipboard) {
      toast.error("Copy is not available in this browser.");
      return;
    }
    try {
      await navigator.clipboard.writeText(account);
      setCopiedAddress(true);
      toast.success("Wallet address copied.");
      window.setTimeout(() => setCopiedAddress(false), 1800);
    } catch {
      toast.error("Could not copy the wallet address.");
    }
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
          <p className="text-sm font-medium text-primary">Self-custody</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Wallet</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Connect an EVM browser wallet to view its native balance and send or receive funds on the active network.
          </p>
        </header>

        {accountsQuery.isError && (
          <Alert variant="destructive">
            <AlertTitle>Wallet connection unavailable</AlertTitle>
            <AlertDescription>{errorMessage(accountsQuery.error)}</AlertDescription>
          </Alert>
        )}

        {!provider ? (
          <Card className="rounded-3xl border-border/70 shadow-sm">
            <CardHeader>
              <div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Wallet aria-hidden="true" />
              </div>
              <CardTitle className="text-xl">Connect a browser wallet</CardTitle>
              <CardDescription>Use MetaMask, Coinbase Wallet, or another EVM-compatible wallet extension.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button asChild type="button" variant="outline">
                <a href="https://metamask.io/download/" target="_blank" rel="noopener noreferrer">
                  Get a wallet
                  <ExternalLink aria-hidden="true" />
                </a>
              </Button>
              <Button type="button" variant="ghost" onClick={() => window.location.reload()}>
                <RefreshCw aria-hidden="true" />
                Reload wallet check
              </Button>
            </CardContent>
          </Card>
        ) : !account ? (
          <Card className="rounded-3xl border-border/70 shadow-sm">
            <CardHeader>
              <div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Wallet aria-hidden="true" />
              </div>
              <CardTitle className="text-xl">Connect your wallet</CardTitle>
              <CardDescription>Your wallet will ask you to approve the connection. Fagram never receives your private key or recovery phrase.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button type="button" onClick={() => connectMutation.mutate()} disabled={connectMutation.isPending}>
                {connectMutation.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Wallet aria-hidden="true" />}
                Connect wallet
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-fagram-primary to-fagram-secondary p-6 text-primary-foreground shadow-lg sm:p-8" aria-label="Wallet balance">
              <div className="pointer-events-none absolute -right-12 -top-16 size-56 rounded-full border border-white/15" aria-hidden="true" />
              <div className="pointer-events-none absolute -right-4 -top-8 size-36 rounded-full border border-white/15" aria-hidden="true" />
              <div className="relative flex flex-wrap items-start justify-between gap-5">
                <div>
                  <p className="text-sm font-medium text-white/80">Native balance</p>
                  <p className="mt-3 font-display text-4xl font-semibold tracking-tight" aria-live="polite">
                    {balanceQuery.isLoading ? "Loading…" : `${formatNativeBalance(balanceQuery.data)} ${network?.symbol || "Native coin"}`}
                  </p>
                  <p className="mt-2 text-sm text-white/80">{network?.name || "Connected EVM network"}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-white hover:bg-white/15 hover:text-white"
                  aria-label="Refresh wallet balance"
                  onClick={() => void queryClient.invalidateQueries({ queryKey: ["evm-wallet"] })}
                >
                  <RefreshCw aria-hidden="true" />
                </Button>
              </div>
              <div className="relative mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 backdrop-blur-sm">
                <div className="min-w-0">
                  <p className="text-xs text-white/70">Connected address</p>
                  <code className="mt-1 block truncate text-sm font-medium">{shortAddress(account)}</code>
                </div>
                <Button type="button" variant="ghost" size="sm" className="shrink-0 text-white hover:bg-white/15 hover:text-white" onClick={copyAddress}>
                  {copiedAddress ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                  Copy
                </Button>
              </div>
            </section>

            {balanceQuery.isError && (
              <Alert variant="destructive">
                <AlertTitle>Could not load balance</AlertTitle>
                <AlertDescription>{errorMessage(balanceQuery.error)}</AlertDescription>
              </Alert>
            )}

            <section className="grid gap-4 sm:grid-cols-2" aria-label="Wallet actions">
              <Card className="rounded-3xl border-border/70 shadow-sm">
                <CardHeader>
                  <div className="mb-2 flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <ArrowUpFromLine aria-hidden="true" />
                  </div>
                  <CardTitle className="text-lg">Send</CardTitle>
                  <CardDescription>Send the native asset on {network?.name || "this network"}.</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button type="button" className="w-full" onClick={() => setSendOpen(true)}>
                    <ArrowUpFromLine aria-hidden="true" />
                    Send funds
                  </Button>
                </CardContent>
              </Card>
              <Card className="rounded-3xl border-border/70 shadow-sm">
                <CardHeader>
                  <div className="mb-2 flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <ArrowDownToLine aria-hidden="true" />
                  </div>
                  <CardTitle className="text-lg">Receive</CardTitle>
                  <CardDescription>Share your public address to receive funds on the active network.</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button type="button" variant="outline" className="w-full" onClick={() => setReceiveOpen(true)}>
                    <ArrowDownToLine aria-hidden="true" />
                    Show address
                  </Button>
                </CardContent>
              </Card>
            </section>

            {lastTransaction && (
              <Card className="rounded-3xl border-border/70 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base">Latest submitted transaction</CardTitle>
                  <CardDescription>Your wallet accepted this transaction request. Confirm its status in your wallet or block explorer.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center justify-between gap-3">
                  <code className="max-w-full truncate text-xs text-muted-foreground">{lastTransaction}</code>
                  <Button type="button" variant="ghost" size="sm" onClick={() => navigator.clipboard?.writeText(lastTransaction)}>
                    <Copy aria-hidden="true" />
                    Copy hash
                  </Button>
                </CardContent>
              </Card>
            )}
          </>
        )}

        <Alert className="border-primary/20 bg-primary/5">
          <ShieldCheck aria-hidden="true" />
          <AlertTitle>Transactions stay under your control</AlertTitle>
          <AlertDescription>
            Fagram sends requests to your connected wallet. Verify the network, recipient, and amount in the wallet before approving. Private keys and recovery phrases are never requested or stored here.
          </AlertDescription>
        </Alert>
      </div>

      <Dialog open={sendOpen} onOpenChange={(open) => { setSendOpen(open); if (!open) setFormError(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send {network?.symbol || "native asset"}</DialogTitle>
            <DialogDescription>Review the recipient and amount. Your wallet will show the final transaction and network fee.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitSend} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="wallet-recipient" className="text-sm font-medium">Recipient address</label>
              <Input
                id="wallet-recipient"
                autoComplete="off"
                inputMode="text"
                placeholder="0x…"
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
                aria-invalid={Boolean(formError && !ADDRESS_PATTERN.test(recipient.trim()))}
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="wallet-amount" className="text-sm font-medium">Amount</label>
              <Input
                id="wallet-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                aria-invalid={Boolean(formError)}
                required
              />
              <p className="text-xs text-muted-foreground">Up to 18 decimal places. Network fees are set by your wallet.</p>
            </div>
            {formError && (
              <Alert variant="destructive">
                <AlertTitle>Transaction not submitted</AlertTitle>
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setSendOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={sendMutation.isPending}>
                {sendMutation.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ArrowUpFromLine aria-hidden="true" />}
                Continue to wallet
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={receiveOpen} onOpenChange={setReceiveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Receive funds</DialogTitle>
            <DialogDescription>Only share this address for assets on {network?.name || "the connected network"}.</DialogDescription>
          </DialogHeader>
          <div className="rounded-2xl bg-muted p-4">
            <p className="text-xs font-medium text-muted-foreground">Public wallet address</p>
            <code className="mt-2 block break-all text-sm">{account}</code>
          </div>
          <Alert>
            <ShieldCheck aria-hidden="true" />
            <AlertDescription>Sending assets on a different network may result in permanent loss.</AlertDescription>
          </Alert>
          <DialogFooter>
            <Button type="button" onClick={copyAddress}>
              {copiedAddress ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              Copy address
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function WalletPreview() {
  return (
    <div className="scrollbar-hide h-full min-h-0 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 pb-8 sm:p-8">
        <header>
          <p className="text-sm font-medium text-primary">Self-custody</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Wallet</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Preview the wallet layout. In the signed-in app, connect an EVM wallet to see its native asset balance and network.
          </p>
        </header>

        <Alert className="border-primary/20 bg-primary/5">
          <ShieldCheck aria-hidden="true" />
          <AlertTitle>Illustrative preview only</AlertTitle>
          <AlertDescription>This sample balance is not real. The preview will not connect to a wallet or request a transaction.</AlertDescription>
        </Alert>

        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-fagram-primary to-fagram-secondary p-6 text-primary-foreground shadow-lg sm:p-8" aria-label="Illustrative wallet balance">
          <div className="pointer-events-none absolute -right-12 -top-16 size-56 rounded-full border border-white/15" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-4 -top-8 size-36 rounded-full border border-white/15" aria-hidden="true" />
          <div className="relative flex flex-wrap items-start justify-between gap-5">
            <div>
              <p className="text-sm font-medium text-white/80">Sample native balance</p>
              <p className="mt-3 font-display text-4xl font-semibold tracking-tight">0.42 ETH</p>
              <p className="mt-2 text-sm text-white/80">Base · illustrative data</p>
            </div>
            <Badge variant="outline" className="border-white/30 bg-white/10 text-white">Demo value</Badge>
          </div>
          <div className="relative mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 backdrop-blur-sm">
            <div className="min-w-0">
              <p className="text-xs text-white/70">Wallet address</p>
              <code className="mt-1 block truncate text-sm font-medium">Connect a wallet to view</code>
            </div>
            <Badge variant="secondary">Not connected</Badge>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2" aria-label="Wallet actions preview">
          <Card className="rounded-3xl border-border/70 shadow-sm">
            <CardHeader>
              <div className="mb-2 flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <ArrowUpFromLine aria-hidden="true" />
              </div>
              <CardTitle className="text-lg">Send</CardTitle>
              <CardDescription>Send a native asset on the wallet&apos;s active EVM network.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button type="button" className="w-full" disabled>
                <ArrowUpFromLine aria-hidden="true" />
                Send funds
              </Button>
            </CardContent>
          </Card>
          <Card className="rounded-3xl border-border/70 shadow-sm">
            <CardHeader>
              <div className="mb-2 flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <ArrowDownToLine aria-hidden="true" />
              </div>
              <CardTitle className="text-lg">Receive</CardTitle>
              <CardDescription>Share your public address to receive funds on the active network.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button type="button" variant="outline" className="w-full" disabled>
                <ArrowDownToLine aria-hidden="true" />
                Show address
              </Button>
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
