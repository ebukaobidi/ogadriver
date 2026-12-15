import { useState, useEffect } from 'react';
import AdminSidebar from '../../components/AdminSidebar';
import {
  Search,
  Filter,
  CreditCard,
  Menu,
  ShieldCheck,
  Briefcase,
  Calendar,
  Zap,
  CheckCircle,
  XCircle,
  Clock,
  Car,
  Users,
  Wallet,
  Loader2
} from 'lucide-react';
import { adminService } from '../../api/admin';

function SubscriptionManagement() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTiers, setActiveTiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'employer' | 'with_car' | 'without_car'

  useEffect(() => {
    loadActiveTiers();
  }, [activeTab]);

  const loadActiveTiers = async () => {
    try {
      setLoading(true);
      let role = 'all';
      let category = '';
      if (activeTab === 'employer') {
        role = 'employer';
      } else if (activeTab === 'with_car') {
        role = 'operative';
        category = 'with_car';
      } else if (activeTab === 'without_car') {
        role = 'operative';
        category = 'without_car';
      }

      const response = await adminService.getSubscriptions(role, category);
      if (response.status === 'success') {
        setActiveTiers(response.data.activeTiers || []);
      }
    } catch (err) {
      console.error('Failed to load active tiers:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredTiers = activeTiers.filter(t => {
    const term = searchTerm.toLowerCase();
    const matchesSearch = (t.employer && t.employer.toLowerCase().includes(term)) ||
                         (t.member && t.member.toLowerCase().includes(term)) ||
                         (t.email && t.email.toLowerCase().includes(term)) ||
                         (t.tierName && t.tierName.toLowerCase().includes(term)) ||
                         (t.id && t.id.toLowerCase().includes(term));
    const matchesStatus = filterStatus === 'all' || (t.status && t.status.toLowerCase() === filterStatus);
    return matchesSearch && matchesStatus;
  });

  const activeCount = activeTiers.filter(t => t.status === 'Active').length;
  const expiredCount = activeTiers.filter(t => t.status === 'Expired').length;
  const driverSubCount = activeTiers.filter(t => t.role === 'operative').length;

  return (
    <div className="min-h-screen bg-slate-950 flex font-sans text-slate-300">
      <AdminSidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />
      
      <div className="flex-1 flex flex-col lg:ml-0 h-screen overflow-hidden">
        
        <header className="bg-slate-900 border-b border-slate-800 p-4 flex justify-between items-center z-10 shrink-0">
          <div className="flex items-center gap-4">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-slate-400 hover:text-white">
              <Menu className="w-6 h-6" />
            </button>
            <h1 className="text-xl font-bold text-white hidden sm:block">Subscribers & Pass Directory</h1>
          </div>
        </header>

        <main className="flex-1 p-6 overflow-y-auto custom-scrollbar">
          
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-black text-white flex items-center gap-2">
                <ShieldCheck className="text-brandMint" /> Active Subscriptions & Passes
              </h1>
              <p className="text-slate-400 mt-1">
                Monitor all operative shift passes (with/without car) and employer recruitment access plans.
              </p>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex items-center gap-4">
              <div className="p-3 bg-brandMint/10 rounded-xl">
                <CheckCircle className="text-brandMint" size={24} />
              </div>
              <div>
                <p className="text-2xl font-black text-white">{activeCount}</p>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Passes</p>
              </div>
            </div>
            
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex items-center gap-4">
              <div className="p-3 bg-blue-500/10 rounded-xl">
                <Car className="text-blue-400" size={24} />
              </div>
              <div>
                <p className="text-2xl font-black text-white">{driverSubCount}</p>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Subscribed Drivers</p>
              </div>
            </div>
            
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex items-center gap-4">
              <div className="p-3 bg-red-500/10 rounded-xl">
                <XCircle className="text-red-500" size={24} />
              </div>
              <div>
                <p className="text-2xl font-black text-white">{expiredCount}</p>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Expired Passes</p>
              </div>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-800 mb-6 pb-2 overflow-x-auto">
            <button 
              onClick={() => setActiveTab('all')}
              className={`pb-2 px-4 text-sm font-bold uppercase tracking-wider transition-colors border-b-2 flex items-center gap-2 shrink-0 ${activeTab === 'all' ? 'border-brandMint text-brandMint' : 'border-transparent text-slate-500 hover:text-slate-300'}`}
            >
              <Users size={16} /> All Subscribers
            </button>
            <button 
              onClick={() => setActiveTab('with_car')}
              className={`pb-2 px-4 text-sm font-bold uppercase tracking-wider transition-colors border-b-2 flex items-center gap-2 shrink-0 ${activeTab === 'with_car' ? 'border-brandMint text-brandMint' : 'border-transparent text-slate-500 hover:text-slate-300'}`}
            >
              <Car size={16} /> Drivers With Car (Fleet)
            </button>
            <button 
              onClick={() => setActiveTab('without_car')}
              className={`pb-2 px-4 text-sm font-bold uppercase tracking-wider transition-colors border-b-2 flex items-center gap-2 shrink-0 ${activeTab === 'without_car' ? 'border-brandMint text-brandMint' : 'border-transparent text-slate-500 hover:text-slate-300'}`}
            >
              <Briefcase size={16} /> Personal Drivers (Without Car)
            </button>
            <button 
              onClick={() => setActiveTab('employer')}
              className={`pb-2 px-4 text-sm font-bold uppercase tracking-wider transition-colors border-b-2 flex items-center gap-2 shrink-0 ${activeTab === 'employer' ? 'border-brandMint text-brandMint' : 'border-transparent text-slate-500 hover:text-slate-300'}`}
            >
              <ShieldCheck size={16} /> Employer Passes
            </button>
          </div>

          {/* Filters */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-6 flex flex-col md:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={20} />
              <input
                type="text"
                placeholder="Search by ID, Name, Email, or Plan Tier..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-brandMint transition-colors"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="bg-slate-950 border border-slate-800 text-white rounded-xl px-4 py-2 focus:outline-none focus:border-brandMint"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="expired">Expired</option>
              </select>
            </div>
          </div>

          {/* Data Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            {loading ? (
              <div className="flex justify-center items-center py-20">
                <Loader2 className="w-8 h-8 text-brandMint animate-spin" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950 border-b border-slate-800">
                      <th className="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Access ID & Status</th>
                      <th className="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Subscriber / Member</th>
                      <th className="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Category & Vehicle</th>
                      <th className="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Plan Tier & Method</th>
                      <th className="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Validity & Days Left</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {filteredTiers.map((tier) => (
                      <tr key={tier.id} className="hover:bg-slate-800/50 transition-colors">
                        <td className="p-4">
                          <span className="font-mono font-bold text-white block mb-1">{tier.id}</span>
                          <span className={`text-[10px] font-mono px-2 py-0.5 rounded uppercase font-bold tracking-widest ${
                            tier.status === 'Active' ? 'bg-brandMint/10 text-brandMint border border-brandMint/20' :
                            'bg-red-500/10 text-red-500 border border-red-500/20'
                          }`}>
                            {tier.status}
                          </span>
                        </td>
                        
                        <td className="p-4">
                          <span className="font-bold text-white text-sm block">{tier.member || tier.employer}</span>
                          <span className="text-xs text-slate-400 block">{tier.email || tier.phone || 'No contact'}</span>
                          <span className="text-[10px] uppercase font-mono text-slate-500 block mt-0.5">
                            {tier.role === 'employer' ? 'Corporate Hirer' : 'Driver Partner'}
                          </span>
                        </td>

                        <td className="p-4">
                          {tier.role === 'employer' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20">
                              <Briefcase size={12} /> Employer Pass
                            </span>
                          ) : tier.driver_category === 'with_car' ? (
                            <div>
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-1">
                                <Car size={12} /> With Car (Fleet)
                              </span>
                              <span className="block text-xs font-mono text-slate-400">{tier.vehicle_summary}</span>
                            </div>
                          ) : (
                            <div>
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-500/10 text-purple-400 border border-purple-500/20 mb-1">
                                <Users size={12} /> Without Car
                              </span>
                              <span className="block text-xs text-slate-400">Personal Driver</span>
                            </div>
                          )}
                        </td>
                        
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                             <CreditCard size={14} className={
                               tier.tierName.includes('Fleet') ? 'text-emerald-400' :
                               tier.tierName.includes('VIP') || tier.tierName.includes('Elite') ? 'text-purple-400' : 'text-blue-400'
                             } />
                             <span className="font-bold text-white text-sm">{tier.tierName}</span>
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs font-mono text-brandMint font-bold">
                              ₦{(tier.amount || 0).toLocaleString()}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 uppercase">
                              {tier.payment_method || 'wallet'}
                            </span>
                          </div>
                        </td>
                        
                        <td className="p-4">
                          <div className="flex items-center gap-1.5 text-sm text-slate-300 font-mono">
                            <Calendar size={14} className="text-slate-500" /> {tier.validUntil}
                          </div>
                          {tier.status === 'Active' ? (
                            <span className="block text-xs font-mono font-bold text-emerald-400 mt-1">
                              {tier.daysRemaining} days remaining
                            </span>
                          ) : (
                            <span className="block text-xs font-mono text-slate-500 mt-1">
                              Expired
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {filteredTiers.length === 0 && (
                      <tr>
                        <td colSpan="5" className="p-8 text-center text-slate-500 font-mono">
                          No subscribers found in this category.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </main>
      </div>
    </div>
  );
}

export default SubscriptionManagement;
