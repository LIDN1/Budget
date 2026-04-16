import { useState, useEffect } from "react";
import { 
  LayoutDashboard, 
  CreditCard, 
  ArrowUpRight, 
  ArrowDownLeft, 
  PieChart, 
  Settings, 
  Bell,
  Plus,
  Wallet,
  ArrowRightLeft,
  Send,
  Sparkles,
  CheckCircle2,
  XCircle,
  LogOut,
  LogIn,
  Trash2,
  X
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  Pie,
  PieChart as RePieChart
} from "recharts";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import { Account, Transaction, TransferRule } from "./types";

import { auth, db, loginWithGoogle, getRedirectResult } from "./lib/firebase";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc,
  doc, 
  serverTimestamp,
  runTransaction
} from "firebase/firestore";

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: any;
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Mock Data
const MOCK_ACCOUNTS: Account[] = [
  { id: "acc_1", userId: "u1", name: "Maaş Hesabı", type: "checking", balance: 15420.50, currency: "TRY", bankName: "Garanti BBVA" },
  { id: "acc_2", userId: "u1", name: "Birikim Hesabı", type: "savings", balance: 45000.00, currency: "TRY", bankName: "İş Bankası" },
  { id: "acc_3", userId: "u1", name: "Bonus Kart", type: "credit_card", balance: -3250.75, limit: 15000, currency: "TRY", bankName: "Garanti BBVA", dueDate: "2026-05-15" }
];

const MOCK_TRANSACTIONS: Transaction[] = [
  { id: "t1", userId: "u1", accountId: "acc_1", amount: 25000, type: "income", category: "Maaş", description: "Nisan Maaşı", date: "2026-04-01T09:00:00Z" },
  { id: "t2", userId: "u1", accountId: "acc_1", amount: -450.50, type: "expense", category: "Market", description: "Migros", date: "2026-04-10T18:30:00Z", merchant: "Migros" },
  { id: "t3", userId: "u1", accountId: "acc_3", amount: -1200, type: "expense", category: "Alışveriş", description: "Trendyol", date: "2026-04-12T14:20:00Z", merchant: "Trendyol" },
  { id: "t4", userId: "u1", accountId: "acc_1", amount: -3500, type: "expense", category: "Kira", description: "Ev Kirası", date: "2026-04-05T10:00:00Z" },
  { id: "t5", userId: "u1", accountId: "acc_1", amount: -150, type: "expense", category: "Ulaşım", description: "İstanbulkart Yükleme", date: "2026-04-14T08:45:00Z" }
];

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884d8"];

// Account form default state
const EMPTY_ACCOUNT_FORM = {
  name: "",
  bankName: "",
  type: "checking" as Account["type"],
  balance: "",
  currency: "TRY",
  limit: "",
  dueDate: "",
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [activeTab, setActiveTab] = useState("overview");
  const [command, setCommand] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [aiResponse, setAiResponse] = useState<any>(null);
  const [showAiDialog, setShowAiDialog] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  // Account dialog
  const [showAccountDialog, setShowAccountDialog] = useState(false);
  const [accountForm, setAccountForm] = useState(EMPTY_ACCOUNT_FORM);
  const [accountFormLoading, setAccountFormLoading] = useState(false);
  const [accountFormError, setAccountFormError] = useState("");
  // Transaction dialog
  const [showTransactionDialog, setShowTransactionDialog] = useState(false);
  const [txForm, setTxForm] = useState({
    accountId: "",
    type: "expense" as Transaction["type"],
    amount: "",
    description: "",
    category: "",
    date: new Date().toISOString().split("T")[0],
  });
  const [txFormLoading, setTxFormLoading] = useState(false);
  const [txFormError, setTxFormError] = useState("");
  // Transfer rules
  const [transferRules, setTransferRules] = useState<TransferRule[]>([]);
  const [showRuleDialog, setShowRuleDialog] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    description: "",
    sourceAccountId: "",
    destinationAccountId: "",
    triggerAmount: "",
    transferAmount: "",
  });
  const [ruleFormLoading, setRuleFormLoading] = useState(false);
  const [ruleFormError, setRuleFormError] = useState("");

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Handle redirect result (fallback when popup is blocked)
  useEffect(() => {
    getRedirectResult(auth).then((result) => {
      if (result?.user) {
        setUser(result.user);
      }
    }).catch((err) => {
      console.error("Redirect auth error:", err);
    });
  }, []);

  // Firestore Listeners
  useEffect(() => {
    if (!user) {
      setAccounts([]);
      setTransactions([]);
      return;
    }

    const accountsQuery = query(collection(db, "accounts"), where("userId", "==", user.uid));
    const unsubAccounts = onSnapshot(accountsQuery, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Account));
      setAccounts(data);
    }, (error) => handleFirestoreError(error, OperationType.LIST, "accounts"));

    const transactionsQuery = query(collection(db, "transactions"), where("userId", "==", user.uid));
    const unsubTransactions = onSnapshot(transactionsQuery, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
      setTransactions(data);
    }, (error) => handleFirestoreError(error, OperationType.LIST, "transactions"));

    const rulesQuery = query(collection(db, "transferRules"), where("userId", "==", user.uid));
    const unsubRules = onSnapshot(rulesQuery, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TransferRule));
      setTransferRules(data);
    }, (error) => handleFirestoreError(error, OperationType.LIST, "transferRules"));

    return () => {
      unsubAccounts();
      unsubTransactions();
      unsubRules();
    };
  }, [user]);

  // Simulate incoming money notification
  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      const newNotif = {
        id: Date.now(),
        title: "Para Geldi!",
        message: "Maaş hesabınıza 1,500 TL geldi.",
        type: "income",
        amount: 1500,
        accountId: "acc_1",
        time: new Date()
      };
      setNotifications(prev => [newNotif, ...prev]);
      
      // Auto-trigger rules
      transferRules.forEach(rule => {
        const sourceAcc = accounts.find(a => a.id === rule.sourceAccountId);
        if (sourceAcc && sourceAcc.balance >= rule.triggerAmount) {
          executeRuleTransfer(rule);
        }
      });
    }, 10000);
    return () => clearTimeout(timer);
  }, [user, transferRules, accounts]);

  const executeRuleTransfer = async (rule: TransferRule) => {
    if (!user) return;
    try {
      await runTransaction(db, async (t) => {
        const sourceRef = doc(db, "accounts", rule.sourceAccountId);
        const destRef = doc(db, "accounts", rule.destinationAccountId);
        const sourceAcc = accounts.find(a => a.id === rule.sourceAccountId);
        const destAcc = accounts.find(a => a.id === rule.destinationAccountId);
        
        if (!sourceAcc || !destAcc) return;

        t.update(sourceRef, { balance: sourceAcc.balance - rule.transferAmount });
        t.update(destRef, { balance: destAcc.balance + rule.transferAmount });
        t.set(doc(collection(db, "transactions")), {
          userId: user.uid,
          accountId: rule.sourceAccountId,
          amount: -rule.transferAmount,
          type: "expense",
          category: "Otomatik Transfer",
          description: rule.description,
          date: new Date().toISOString()
        });
      });
    } catch (e) { console.error(e); }
  };

  const handleCommand = async (e: any) => {
    e.preventDefault();
    if (!command.trim()) return;

    setIsProcessing(true);
    try {
      const res = await fetch("/api/ai/parse-transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction: command }),
      });
      const result = await res.json();
      setAiResponse(result);
    } catch (error) {
      setAiResponse({ isValid: false });
    } finally {
      setIsProcessing(false);
      setShowAiDialog(true);
      setCommand("");
    }
  };

  const executeTransfer = async () => {
    if (!aiResponse || !aiResponse.isValid || !user) return;

    const { source, destination, amount } = aiResponse;
    const sourceAcc = accounts.find(a => a.name.toLowerCase().includes(source.toLowerCase()));
    const destAcc = accounts.find(a => a.name.toLowerCase().includes(destination.toLowerCase()));

    if (!sourceAcc || !destAcc) {
      alert("Hesaplar bulunamadı.");
      return;
    }

    try {
      await runTransaction(db, async (transaction) => {
        const sourceRef = doc(db, "accounts", sourceAcc.id);
        const destRef = doc(db, "accounts", destAcc.id);
        
        transaction.update(sourceRef, { balance: sourceAcc.balance - amount });
        transaction.update(destRef, { balance: destAcc.balance + amount });

        const transRef = doc(collection(db, "transactions"));
        transaction.set(transRef, {
          userId: user.uid,
          accountId: sourceAcc.id,
          amount: -amount,
          type: "expense",
          category: "Transfer",
          description: `${destAcc.name} hesabına transfer`,
          date: new Date().toISOString()
        });
      });
      setShowAiDialog(false);
      setAiResponse(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "transfer_transaction");
    }
  };

  // Add a new account
  const addAccount = async () => {
    if (!user) return;
    if (!accountForm.name.trim() || !accountForm.bankName.trim()) {
      setAccountFormError("Hesap adı ve banka adı zorunludur.");
      return;
    }
    const balance = parseFloat(accountForm.balance.replace(",", ".")) || 0;
    const newAcc: Omit<Account, "id"> = {
      userId: user.uid,
      name: accountForm.name.trim(),
      bankName: accountForm.bankName.trim(),
      type: accountForm.type,
      balance: accountForm.type === "credit_card" ? -Math.abs(balance) : balance,
      currency: "TRY",
      ...(accountForm.type === "credit_card" && {
        limit: parseFloat(accountForm.limit.replace(",", ".")) || 0,
        dueDate: accountForm.dueDate || new Date().toISOString().split("T")[0],
      }),
    };
    setAccountFormLoading(true);
    try {
      await addDoc(collection(db, "accounts"), newAcc);
      setShowAccountDialog(false);
      setAccountForm(EMPTY_ACCOUNT_FORM);
      setAccountFormError("");
    } catch (error) {
      setAccountFormError("Hesap eklenirken hata oluştu.");
      handleFirestoreError(error, OperationType.CREATE, "accounts");
    } finally {
      setAccountFormLoading(false);
    }
  };

  // Delete an account
  const deleteAccount = async (accountId: string) => {
    if (!window.confirm("Bu hesabı silmek istediğinize emin misiniz?")) return;
    try {
      await deleteDoc(doc(db, "accounts", accountId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `accounts/${accountId}`);
    }
  };

  // Add a new transaction
  const addTransaction = async () => {
    if (!user) return;
    if (!txForm.accountId || !txForm.amount || !txForm.description.trim()) {
      setTxFormError("İşlem hesabı, tutar ve açıklama zorunludur.");
      return;
    }
    const amount = parseFloat(txForm.amount.replace(",", "."));
    if (isNaN(amount) || amount <= 0) {
      setTxFormError("Geçerli bir tutar girin.");
      return;
    }
    const account = accounts.find(a => a.id === txForm.accountId);
    if (!account) return;
    const finalAmount = txForm.type === "expense" ? -Math.abs(amount) : Math.abs(amount);
    const newBalance = account.balance + finalAmount;
    setTxFormLoading(true);
    try {
      await runTransaction(db, async (t) => {
        t.set(doc(collection(db, "transactions")), {
          userId: user.uid,
          accountId: txForm.accountId,
          amount: finalAmount,
          type: txForm.type,
          category: txForm.category.trim() || "Diğer",
          description: txForm.description.trim(),
          date: new Date(txForm.date).toISOString(),
        });
        t.update(doc(db, "accounts", txForm.accountId), { balance: newBalance });
      });
      setShowTransactionDialog(false);
      setTxForm({ accountId: "", type: "expense", amount: "", description: "", category: "", date: new Date().toISOString().split("T")[0] });
      setTxFormError("");
    } catch (error) {
      setTxFormError("İşlem eklenirken hata oluştu.");
      handleFirestoreError(error, OperationType.CREATE, "transactions");
    } finally {
      setTxFormLoading(false);
    }
  };

  // Delete a transaction
  const deleteTransaction = async (tx: Transaction) => {
    if (!window.confirm("İşlemi silmek istediğinize emin misiniz?")) return;
    try {
      const account = accounts.find(a => a.id === tx.accountId);
      await runTransaction(db, async (t) => {
        t.delete(doc(db, "transactions", tx.id));
        if (account) {
          t.update(doc(db, "accounts", tx.accountId), { balance: account.balance - tx.amount });
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `transactions/${tx.id}`);
    }
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4 font-sans">
        <Card className="max-w-md w-full p-10 text-center space-y-8 shadow-2xl border-none rounded-[32px]">
          <div className="w-20 h-20 bg-accent rounded-3xl flex items-center justify-center text-white mx-auto shadow-xl shadow-accent/20">
            <Wallet size={40} />
          </div>
          <div className="space-y-3">
            <h1 className="text-4xl font-black tracking-tight text-text-primary">ParaAkış</h1>
            <p className="text-text-secondary font-medium">Finansal özgürlüğünüzü yönetmeye bugün başlayın.</p>
          </div>
          <Button onClick={loginWithGoogle} className="w-full h-14 theme-btn-primary gap-4 text-lg rounded-2xl">
            <div className="w-6 h-6 bg-white rounded-full flex items-center justify-center">
              <LogIn size={14} className="text-accent" />
            </div>
            Google ile Giriş Yap
          </Button>
          <p className="text-[11px] text-text-secondary uppercase tracking-widest font-bold opacity-50">Güvenli ve Hızlı Erişim</p>
        </Card>
      </div>
    );
  }

  const totalBalance = accounts.reduce((sum, acc) => sum + acc.balance, 0);
  const monthlyIncome = transactions
    .filter(t => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);
  const monthlyExpense = Math.abs(transactions
    .filter(t => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0));

  const spendingByCategory = transactions
    .filter(t => t.type === "expense")
    .reduce((acc: any, t) => {
      acc[t.category] = (acc[t.category] || 0) + Math.abs(t.amount);
      return acc;
    }, {});

  const pieData = Object.keys(spendingByCategory).map(cat => ({
    name: cat,
    value: spendingByCategory[cat]
  }));

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row font-sans">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-card border-r border-border-theme flex flex-col z-50">
        <div className="p-8">
          <div className="flex items-center gap-3 text-accent mb-10">
            <div className="w-10 h-10 bg-accent rounded-xl flex items-center justify-center text-white shadow-lg shadow-accent/20">
              <Wallet size={24} />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-text-primary">ParaAkış</h1>
          </div>
          
          <nav className="space-y-2">
            {[
              { id: "overview", label: "Genel Bakış", icon: LayoutDashboard },
              { id: "accounts", label: "Hesaplarım & Kartlarım", icon: CreditCard },
              { id: "analysis", label: "Analiz", icon: PieChart },
              { id: "rules", label: "Transfer Kuralları", icon: ArrowRightLeft },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
                  activeTab === item.id 
                    ? "bg-accent text-white shadow-md shadow-accent/20" 
                    : "text-text-secondary hover:bg-background hover:text-text-primary"
                }`}
              >
                <item.icon size={20} />
                <span className="font-medium text-sm">{item.label}</span>
              </button>
            ))}
          </nav>
        </div>
        
        <div className="mt-auto p-8 border-t border-border-theme">
          <button className="w-full flex items-center gap-3 px-4 py-3 text-text-secondary hover:text-danger transition-colors rounded-xl hover:bg-red-50">
            <Settings size={20} />
            <span className="font-medium text-sm">Ayarlar</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 md:p-10 pb-24 overflow-y-auto">
        <header className="flex justify-between items-center mb-10">
          <div>
            <h2 className="text-2xl font-bold text-text-primary">Hoş Geldiniz, {user.displayName?.split(' ')[0]}</h2>
            <p className="text-text-secondary text-sm">Finansal durumunuz bugün harika görünüyor.</p>
          </div>
          <div className="flex items-center gap-6">
            <div className="relative">
              <Button variant="ghost" size="icon" className="rounded-full text-text-secondary hover:bg-white border border-transparent hover:border-border-theme">
                <Bell size={20} />
                {notifications.length > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 bg-danger rounded-full border-2 border-card"></span>
                )}
              </Button>
            </div>
            <div className="flex items-center gap-4 pl-6 border-l border-border-theme">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-bold text-text-primary">{user.displayName}</p>
                <p className="text-[11px] text-text-secondary uppercase tracking-wider">Premium Üye</p>
              </div>
              <div className="w-10 h-10 bg-gray-200 rounded-full overflow-hidden border border-border-theme ring-2 ring-white">
                <img 
                  src={user.photoURL || `https://picsum.photos/seed/${user.uid}/100/100`} 
                  alt="User" 
                  referrerPolicy="no-referrer"
                />
              </div>
              <Button variant="ghost" size="icon" onClick={() => signOut(auth)} className="text-text-secondary hover:text-danger">
                <LogOut size={18} />
              </Button>
            </div>
          </div>
        </header>

        {accounts.length === 0 && (
          <div className="mb-8 p-6 bg-accent/5 border border-accent/20 rounded-2xl flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-accent/10 rounded-2xl flex items-center justify-center text-accent">
                <Wallet size={24} />
              </div>
              <div>
                <h3 className="font-bold text-text-primary">Henüz hesap eklemediniz</h3>
                <p className="text-sm text-text-secondary">İlk hesabınızı ekleyerek başlayın.</p>
              </div>
            </div>
            <Button onClick={() => { setShowAccountDialog(true); }} className="theme-btn-primary gap-2">
              <Plus size={16} />
              Hesap Ekle
            </Button>
          </div>
        )}

        {/* AI Command Bar */}
        <div className="fixed bottom-10 left-64 right-10 z-40 px-8 hidden md:block">
          <form onSubmit={handleCommand} className="max-w-3xl mx-auto relative">
            <div className="absolute left-5 top-1/2 -translate-y-1/2 text-accent">
              <Sparkles size={22} />
            </div>
            <Input 
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="Talimat verin: 'Gelen parayı birikim hesabına aktar'..." 
              className="w-full h-16 pl-14 pr-20 bg-white shadow-2xl border-none rounded-2xl focus-visible:ring-accent text-lg font-medium placeholder:text-text-secondary/50"
              disabled={isProcessing}
            />
            <Button 
              type="submit" 
              size="icon" 
              className="absolute right-3 top-3 h-10 w-10 rounded-xl bg-accent hover:bg-accent/90 shadow-lg shadow-accent/20"
              disabled={isProcessing || !command.trim()}
            >
              {isProcessing ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Send size={18} />
              )}
            </Button>
          </form>
        </div>

        {/* AI Confirmation Dialog */}
        <Dialog open={showAiDialog} onOpenChange={setShowAiDialog}>
          <DialogContent className="sm:max-w-md theme-card border-none shadow-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3 text-xl font-bold text-text-primary">
                <div className="w-10 h-10 bg-accent/10 text-accent rounded-xl flex items-center justify-center">
                  <Sparkles size={20} />
                </div>
                İşlemi Onaylayın
              </DialogTitle>
              <DialogDescription className="text-text-secondary">
                Yapay zeka talimatınızı anladı. Lütfen detayları kontrol edin.
              </DialogDescription>
            </DialogHeader>
            {aiResponse && aiResponse.isValid ? (
              <div className="space-y-6 py-6">
                <div className="flex items-center justify-between p-6 bg-background rounded-2xl border border-border-theme/50">
                  <div className="text-center flex-1">
                    <p className="text-[10px] text-text-secondary uppercase font-bold tracking-widest mb-1">Kaynak</p>
                    <p className="font-bold text-text-primary">{aiResponse.source}</p>
                  </div>
                  <div className="w-10 h-10 bg-accent/10 text-accent rounded-full flex items-center justify-center">
                    <ArrowRightLeft size={20} />
                  </div>
                  <div className="text-center flex-1">
                    <p className="text-[10px] text-text-secondary uppercase font-bold tracking-widest mb-1">Hedef</p>
                    <p className="font-bold text-text-primary">{aiResponse.destination}</p>
                  </div>
                </div>
                <div className="text-center p-6 bg-accent/5 rounded-2xl border border-accent/10">
                  <p className="text-[10px] text-accent uppercase font-bold tracking-widest mb-1">Transfer Tutarı</p>
                  <p className="text-4xl font-black text-accent">
                    {aiResponse.amount.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                  </p>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center space-y-4">
                <div className="w-16 h-16 bg-danger/10 text-danger rounded-full flex items-center justify-center mx-auto">
                  <XCircle size={32} />
                </div>
                <p className="text-text-secondary font-medium">Üzgünüm, talimatınızı tam olarak anlayamadım. Lütfen daha net bir ifade kullanın.</p>
              </div>
            )}
            <DialogFooter className="flex gap-3 sm:justify-center pt-2">
              <Button variant="ghost" onClick={() => setShowAiDialog(false)} className="font-bold text-text-secondary hover:bg-background h-12 px-8">İptal</Button>
              {aiResponse?.isValid && (
                <Button className="theme-btn-primary h-12 px-8 gap-2" onClick={executeTransfer}>
                  <CheckCircle2 size={18} />
                  Onayla ve Gönder
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {activeTab === "overview" && (
          <div className="space-y-8">
            {/* Stats Overview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card className="theme-card bg-accent text-white border-none shadow-lg shadow-accent/20">
                <CardHeader className="pb-2">
                  <CardTitle className="theme-card-title text-white/80 mb-0">Toplam Varlık</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-[32px] font-bold">
                    {totalBalance.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                  </div>
                  <p className="text-[12px] mt-2 text-success-color font-medium">↑ %2.4 (Geçen aya göre)</p>
                </CardContent>
              </Card>

              <Card className="theme-card">
                <CardHeader className="pb-2">
                  <CardTitle className="theme-card-title">Aylık Gelir</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-[32px] font-bold text-success">
                    +{monthlyIncome.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                  </div>
                  <div className="flex items-center gap-1 text-[11px] mt-2 text-success font-semibold uppercase tracking-wider">
                    <ArrowUpRight size={14} />
                    <span>12% artış</span>
                  </div>
                </CardContent>
              </Card>

              <Card className="theme-card">
                <CardHeader className="pb-2">
                  <CardTitle className="theme-card-title">Aylık Gider</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-[32px] font-bold text-danger">
                    -{monthlyExpense.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                  </div>
                  <div className="flex items-center gap-1 text-[11px] mt-2 text-danger font-semibold uppercase tracking-wider">
                    <ArrowDownLeft size={14} />
                    <span>5% azalış</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Accounts List */}
              <div className="lg:col-span-2 space-y-6">
                <div className="flex justify-between items-center">
                  <h3 className="text-lg font-bold text-text-primary">Hesaplarım</h3>
                  <Button variant="ghost" size="sm" className="text-accent font-bold text-xs uppercase tracking-wider" onClick={() => setActiveTab("accounts")}>
                    Tümünü Gör
                  </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {accounts.slice(0, 2).map(acc => (
                    <Card key={acc.id} className="theme-card hover:border-accent transition-colors cursor-pointer group">
                      <CardContent className="p-0">
                        <div className="flex justify-between items-start mb-6">
                          <div className="p-2.5 bg-background rounded-xl group-hover:bg-accent/5 transition-colors">
                            <CreditCard className="text-text-secondary group-hover:text-accent" size={20} />
                          </div>
                          <Badge className={`rounded-full px-3 py-1 text-[10px] uppercase font-bold tracking-wider ${
                            acc.type === "credit_card" ? "bg-danger/10 text-danger border-none" : "bg-accent/10 text-accent border-none"
                          }`}>
                            {acc.type === "checking" ? "Vadesiz" : acc.type === "savings" ? "Vadeli" : "Kredi Kartı"}
                          </Badge>
                        </div>
                        <h4 className="font-bold text-text-primary text-base">{acc.name}</h4>
                        <p className="text-xs text-text-secondary mb-6">{acc.bankName}</p>
                        <div className="text-2xl font-bold text-text-primary">
                          {acc.balance.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                {/* Recent Transactions */}
                <div className="space-y-6">
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-bold text-text-primary">Son İşlemler</h3>
                    <Button size="sm" className="theme-btn-primary gap-1.5 text-xs h-8 px-3" onClick={() => setShowTransactionDialog(true)}>
                      <Plus size={14} />
                      İşlem Ekle
                    </Button>
                  </div>
                  <Card className="theme-card p-0 overflow-hidden">
                    <CardContent className="p-0">
                      <ScrollArea className="h-[350px]">
                        <div className="divide-y divide-border-theme/50">
                          {transactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(t => (
                            <div key={t.id} className="group flex items-center justify-between p-5 hover:bg-background transition-colors">
                              <div className="flex items-center gap-5">
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                                  t.type === "income" ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
                                }`}>
                                  {t.type === "income" ? <ArrowUpRight size={20} /> : <ArrowDownLeft size={20} />}
                                </div>
                                <div>
                                  <p className="font-bold text-sm text-text-primary">{t.description}</p>
                                  <p className="text-[11px] text-text-secondary mt-0.5 uppercase tracking-wide">
                                    {format(new Date(t.date), "d MMMM yyyy", { locale: tr })} • {t.category}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className={`font-bold text-base ${t.type === "income" ? "text-success" : "text-danger"}`}>
                                  {t.type === "income" ? "+" : ""}
                                  {t.amount.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                                </div>
                                <button
                                  onClick={() => deleteTransaction(t)}
                                  className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg hover:bg-danger/10 text-text-secondary hover:text-danger"
                                  title="İşlemi sil"
                                >
                                  <X size={15} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                    </CardContent>
                  </Card>
                </div>
              </div>

              {/* Right Column: Spending Analysis */}
              <div className="space-y-6">
                <h3 className="text-lg font-bold text-text-primary">Harcama Analizi</h3>
                <Card className="theme-card">
                  <CardHeader className="p-0 mb-6">
                    <CardTitle className="theme-card-title mb-0">Kategorilere Göre Harcama</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="h-[220px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <RePieChart>
                          <Pie
                            data={pieData}
                            cx="50%"
                            cy="50%"
                            innerRadius={65}
                            outerRadius={85}
                            paddingAngle={8}
                            dataKey="value"
                            stroke="none"
                          >
                            {pieData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip 
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                            formatter={(value: number) => value.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                          />
                        </RePieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-8 space-y-4">
                      {pieData.map((item, index) => (
                        <div key={item.name} className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></div>
                            <span className="text-xs font-medium text-text-secondary uppercase tracking-wider">{item.name}</span>
                          </div>
                          <span className="text-sm font-bold text-text-primary">{item.value.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card className="theme-card bg-accent text-white border-none shadow-xl shadow-accent/20">
                  <CardContent className="p-2">
                    <h4 className="font-bold text-lg mb-2">Akıllı Transfer</h4>
                    <p className="text-sm text-white/80 mb-6 leading-relaxed">Gelen parayı otomatik olarak başka bir hesaba yönlendirecek kurallar oluşturun.</p>
                    <Button variant="secondary" className="w-full bg-white text-accent hover:bg-white/90 font-bold rounded-xl h-11" onClick={() => setActiveTab("rules")}>
                      Kural Oluştur
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        )}

        {activeTab === "accounts" && (
          <div className="space-y-10">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-bold text-text-primary">Hesaplarım & Kartım</h2>
              <Button className="theme-btn-primary gap-2" onClick={() => setShowAccountDialog(true)}>
                <Plus size={16} />
                Yeni Ekle
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
              <div className="lg:col-span-2 space-y-8">
                <h3 className="text-lg font-bold text-text-primary uppercase tracking-wider">Aktif Hesaplar</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {accounts.map(acc => (
                    <Card key={acc.id} className="theme-card relative overflow-hidden group hover:border-accent transition-colors">
                      {acc.type === "credit_card" && (
                        <div className="absolute top-0 left-0 w-1.5 h-full bg-danger" />
                      )}
                      <CardContent className="p-1">
                        <div className="flex justify-between items-start mb-6">
                          <div className="p-2.5 bg-background rounded-xl group-hover:bg-accent/5 transition-colors">
                            <CreditCard className="text-text-secondary group-hover:text-accent" size={20} />
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge className={`rounded-full px-3 py-1 text-[10px] uppercase font-bold tracking-wider ${
                              acc.type === "credit_card" ? "bg-danger/10 text-danger border-none" : "bg-accent/10 text-accent border-none"
                            }`}>
                              {acc.type === "checking" ? "Vadesiz" : acc.type === "savings" ? "Vadeli" : "Kredi Kartı"}
                            </Badge>
                            <button
                              onClick={() => deleteAccount(acc.id)}
                              className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg hover:bg-danger/10 text-text-secondary hover:text-danger"
                              title="Hesabı sil"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                        <h4 className="font-bold text-text-primary text-base">{acc.name}</h4>
                        <p className="text-xs text-text-secondary mb-6">{acc.bankName}</p>
                        <div className={`text-[32px] font-bold ${acc.type === "credit_card" ? "text-danger" : "text-text-primary"}`}>
                          {acc.balance.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                        </div>
                        
                        {acc.type === "credit_card" && (
                          <div className="mt-8 pt-8 border-t border-border-theme/50 space-y-5">
                            <div className="flex justify-between text-xs uppercase tracking-wider font-bold">
                              <span className="text-text-secondary">Kullanılabilir Limit</span>
                              <span className="text-text-primary">{(acc.limit! + acc.balance).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}</span>
                            </div>
                            <div className="flex justify-between text-xs uppercase tracking-wider font-bold">
                              <span className="text-text-secondary">Son Ödeme Tarihi</span>
                              <span className="text-text-primary">{format(new Date(acc.dueDate!), "d MMMM", { locale: tr })}</span>
                            </div>
                            <div className="space-y-2">
                              <Progress value={(Math.abs(acc.balance) / acc.limit!) * 100} className="h-1.5 bg-background" />
                              <p className="text-[10px] text-text-secondary text-right uppercase font-bold tracking-widest">Limit: {acc.limit?.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}</p>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>

              <div className="space-y-8">
                <h3 className="text-lg font-bold text-text-primary uppercase tracking-wider">Kart Harcamaları</h3>
                <Card className="theme-card">
                  <CardHeader className="p-0 mb-8">
                    <CardTitle className="theme-card-title mb-0">Bonus Kart Harcama Dağılımı</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="space-y-6">
                      {transactions
                        .filter(t => t.accountId === "acc_3")
                        .reduce((acc: any, t) => {
                          const existing = acc.find((item: any) => item.category === t.category);
                          if (existing) existing.amount += Math.abs(t.amount);
                          else acc.push({ category: t.category, amount: Math.abs(t.amount) });
                          return acc;
                        }, [])
                        .map((item: any) => (
                          <div key={item.category} className="space-y-3">
                            <div className="flex justify-between items-center">
                              <span className="text-xs font-bold text-text-secondary uppercase tracking-wider">{item.category}</span>
                              <span className="text-sm font-bold text-text-primary">{item.amount.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}</span>
                            </div>
                            <Progress value={(item.amount / 3250) * 100} className="h-1 bg-background" />
                          </div>
                        ))
                      }
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        )}

        {activeTab === "rules" && (
          <div className="space-y-10">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-2xl font-bold text-text-primary">Transfer Kuralları</h2>
                <p className="text-text-secondary text-sm">Gelen parayı otomatik olarak yönetin.</p>
              </div>
              <Button className="theme-btn-primary gap-2">
                <Plus size={16} />
                Yeni Kural
              </Button>
            </div>

            <Card className="theme-card bg-[#e0e7ff] border-[#c7d2fe]">
              <CardHeader className="p-0 mb-8">
                <CardTitle className="theme-card-title text-accent mb-0">Akıllı Aktarım Kuralları</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="space-y-4">
                  <div className="bg-white p-5 rounded-[12px] border border-border-theme/50 flex items-center justify-between group hover:shadow-sm transition-shadow">
                    <div className="flex items-center gap-5">
                      <div className="w-12 h-12 bg-accent/10 text-accent rounded-full flex items-center justify-center">
                        <ArrowRightLeft size={24} />
                      </div>
                      <div>
                        <h4 className="font-bold text-text-primary">Maaş Yönlendirme</h4>
                        <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                          <strong>Eğer:</strong> Vadesiz TL hesabıma para gelirse<br/>
                          <strong>Aksiyon:</strong> %50'sini Yatırım Hesabına aktar.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <Badge className="bg-success/10 text-success hover:bg-success/10 border-none rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider">✓ Aktif</Badge>
                      <Button variant="ghost" size="sm" className="text-accent font-bold text-[11px] uppercase tracking-widest">Düzenle</Button>
                    </div>
                  </div>

                  <div className="bg-white p-5 rounded-[12px] border border-border-theme/50 flex items-center justify-between group hover:shadow-sm transition-shadow">
                    <div className="flex items-center gap-5">
                      <div className="w-12 h-12 bg-background text-text-secondary rounded-full flex items-center justify-center">
                        <ArrowRightLeft size={24} />
                      </div>
                      <div>
                        <h4 className="font-bold text-text-primary">Kredi Kartı Ödemesi</h4>
                        <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                          <strong>Eğer:</strong> Maaş yatarsa<br/>
                          <strong>Aksiyon:</strong> Kredi kartı borcunu kapat.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <Badge className="bg-background text-text-secondary hover:bg-background border-none rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider">Pasif</Badge>
                      <Button variant="ghost" size="sm" className="text-accent font-bold text-[11px] uppercase tracking-widest">Düzenle</Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {activeTab === "analysis" && (
          <div className="space-y-10">
            <h2 className="text-2xl font-bold text-text-primary">Detaylı Analiz</h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
              <Card className="theme-card">
                <CardHeader className="p-0 mb-8">
                  <CardTitle className="theme-card-title mb-0">Aylık Harcama Trendi</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={[
                        { name: 'Ocak', amount: 4000 },
                        { name: 'Şubat', amount: 3000 },
                        { name: 'Mart', amount: 5000 },
                        { name: 'Nisan', amount: monthlyExpense },
                      ]}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                        <Tooltip 
                          contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                        />
                        <Bar dataKey="amount" fill="var(--accent-color)" radius={[6, 6, 0, 0]} barSize={40} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card className="theme-card">
                <CardHeader className="p-0 mb-8">
                  <CardTitle className="theme-card-title mb-0">Gider Dağılımı</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                   <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <RePieChart>
                        <Pie
                          data={pieData}
                          cx="50%"
                          cy="50%"
                          innerRadius={80}
                          outerRadius={110}
                          paddingAngle={8}
                          dataKey="value"
                          stroke="none"
                        >
                          {pieData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip 
                          contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                        />
                      </RePieChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </main>

      {/* Add Account Dialog */}
      <Dialog open={showAccountDialog} onOpenChange={(open) => {
        setShowAccountDialog(open);
        if (!open) { setAccountForm(EMPTY_ACCOUNT_FORM); setAccountFormError(""); }
      }}>
        <DialogContent className="sm:max-w-md theme-card border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3 text-xl font-bold text-text-primary">
              <div className="w-10 h-10 bg-accent/10 text-accent rounded-xl flex items-center justify-center">
                <CreditCard size={20} />
              </div>
              Yeni Hesap Ekle
            </DialogTitle>
            <DialogDescription className="text-text-secondary">
              Hesap bilgilerini girerek finansal tablonuza ekleyin.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Hesap Türü */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Hesap Türü</label>
              <div className="grid grid-cols-3 gap-2">
                {(["checking", "savings", "credit_card"] as const).map(t => (
                  <button
                    key={t}
                    onClick={() => setAccountForm(f => ({ ...f, type: t }))}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border-2 transition-all ${
                      accountForm.type === t
                        ? "border-accent bg-accent text-white"
                        : "border-border-theme bg-background text-text-secondary hover:border-accent/50"
                    }`}
                  >
                    {t === "checking" ? "Vadesiz" : t === "savings" ? "Vadeli" : "Kredi Kartı"}
                  </button>
                ))}
              </div>
            </div>

            {/* Hesap Adı */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Hesap Adı</label>
              <Input
                placeholder="Ör: Maaş Hesabı"
                value={accountForm.name}
                onChange={e => setAccountForm(f => ({ ...f, name: e.target.value }))}
                className="h-11 rounded-xl border-border-theme focus-visible:ring-accent"
              />
            </div>

            {/* Banka Adı */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Banka</label>
              <Input
                placeholder="Ör: Garanti BBVA"
                value={accountForm.bankName}
                onChange={e => setAccountForm(f => ({ ...f, bankName: e.target.value }))}
                className="h-11 rounded-xl border-border-theme focus-visible:ring-accent"
              />
            </div>

            {/* Bakiye */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">
                {accountForm.type === "credit_card" ? "Mevcut Borc (TL)" : "Mevcut Bakiye (TL)"}
              </label>
              <Input
                type="number"
                placeholder="0.00"
                value={accountForm.balance}
                onChange={e => setAccountForm(f => ({ ...f, balance: e.target.value }))}
                className="h-11 rounded-xl border-border-theme focus-visible:ring-accent"
              />
            </div>

            {/* Kredi kartı özel alanlar */}
            {accountForm.type === "credit_card" && (
              <div className="grid grid-cols-2 gap-3 p-4 bg-danger/5 rounded-xl border border-danger/10">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Kart Limiti (TL)</label>
                  <Input
                    type="number"
                    placeholder="15000"
                    value={accountForm.limit}
                    onChange={e => setAccountForm(f => ({ ...f, limit: e.target.value }))}
                    className="h-11 rounded-xl border-border-theme focus-visible:ring-accent"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Son Ödeme Tarihi</label>
                  <Input
                    type="date"
                    value={accountForm.dueDate}
                    onChange={e => setAccountForm(f => ({ ...f, dueDate: e.target.value }))}
                    className="h-11 rounded-xl border-border-theme focus-visible:ring-accent"
                  />
                </div>
              </div>
            )}

            {accountFormError && (
              <p className="text-sm text-danger font-medium">{accountFormError}</p>
            )}
          </div>

          <DialogFooter className="gap-3">
            <Button variant="ghost" onClick={() => setShowAccountDialog(false)} className="font-bold text-text-secondary h-11 px-6">
              İptal
            </Button>
            <Button
              className="theme-btn-primary h-11 px-6 gap-2"
              onClick={addAccount}
              disabled={accountFormLoading}
            >
              {accountFormLoading ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Plus size={16} />
              )}
              Hesabı Ekle
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Transaction Dialog */}
      <Dialog open={showTransactionDialog} onOpenChange={(open) => {
        setShowTransactionDialog(open);
        if (!open) {
          setTxForm({ accountId: "", type: "expense", amount: "", description: "", category: "", date: new Date().toISOString().split("T")[0] });
          setTxFormError("");
        }
      }}>
        <DialogContent className="sm:max-w-md theme-card border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3 text-xl font-bold text-text-primary">
              <div className="w-10 h-10 bg-accent/10 text-accent rounded-xl flex items-center justify-center">
                <ArrowRightLeft size={20} />
              </div>
              Yeni İşlem Ekle
            </DialogTitle>
            <DialogDescription className="text-text-secondary">
              Gelir veya gider işleminizi kayıt altına alın.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Gelir / Gider Toggle */}
            <div className="grid grid-cols-2 gap-2">
              {(["income", "expense"] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setTxForm(f => ({ ...f, type: t }))}
                  className={`py-2.5 rounded-xl text-sm font-bold border-2 transition-all ${
                    txForm.type === t
                      ? t === "income"
                        ? "border-success bg-success text-white"
                        : "border-danger bg-danger text-white"
                      : "border-border-theme bg-background text-text-secondary"
                  }`}
                >
                  {t === "income" ? "↑ Gelir" : "↓ Gider"}
                </button>
              ))}
            </div>

            {/* Hesap Seç */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Hesap</label>
              <select
                value={txForm.accountId}
                onChange={e => setTxForm(f => ({ ...f, accountId: e.target.value }))}
                className="w-full h-11 px-3 rounded-xl border-2 border-border-theme bg-background text-text-primary text-sm font-medium focus:outline-none focus:border-accent"
              >
                <option value="">Hesap seçin...</option>
                {accounts.map(a => (
                  <option key={a.id} value={a.id}>{a.name} — {a.bankName}</option>
                ))}
              </select>
            </div>

            {/* Tutar */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Tutar (TL)</label>
              <Input
                type="number"
                placeholder="0.00"
                value={txForm.amount}
                onChange={e => setTxForm(f => ({ ...f, amount: e.target.value }))}
                className="h-11 rounded-xl border-border-theme focus-visible:ring-accent"
              />
            </div>

            {/* Açıklama */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Açıklama</label>
              <Input
                placeholder="Ör: Migros, Ev Kirası, Nisan Maaşı..."
                value={txForm.description}
                onChange={e => setTxForm(f => ({ ...f, description: e.target.value }))}
                className="h-11 rounded-xl border-border-theme focus-visible:ring-accent"
              />
            </div>

            {/* Kategori */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Kategori</label>
              <select
                value={txForm.category}
                onChange={e => setTxForm(f => ({ ...f, category: e.target.value }))}
                className="w-full h-11 px-3 rounded-xl border-2 border-border-theme bg-background text-text-primary text-sm font-medium focus:outline-none focus:border-accent"
              >
                <option value="">Kategori seçin...</option>
                {["Market","Restoran","Ulaşım","Kira","Faturalar","Sağlık","Eğitim","Alışveriş","Eğlence","Maaş","Yatırım","Transfer","Diğer"].map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {/* Tarih */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Tarih</label>
              <Input
                type="date"
                value={txForm.date}
                onChange={e => setTxForm(f => ({ ...f, date: e.target.value }))}
                className="h-11 rounded-xl border-border-theme focus-visible:ring-accent"
              />
            </div>

            {txFormError && (
              <p className="text-sm text-danger font-medium">{txFormError}</p>
            )}
          </div>

          <DialogFooter className="gap-3">
            <Button variant="ghost" onClick={() => setShowTransactionDialog(false)} className="font-bold text-text-secondary h-11 px-6">
              İptal
            </Button>
            <Button
              className="theme-btn-primary h-11 px-6 gap-2"
              onClick={addTransaction}
              disabled={txFormLoading}
            >
              {txFormLoading ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <CheckCircle2 size={16} />
              )}
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
