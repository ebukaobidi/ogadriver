import React, { useState, useEffect } from 'react';
import AdminSidebar from '../../components/AdminSidebar';
import AdminHeader from '../../components/AdminHeader';
import api from '../../api/axios';
import {
  Car,
  Search,
  CheckCircle,
  XCircle,
  Clock,
  Eye,
  AlertTriangle,
  RefreshCw,
  X,
  FileCheck,
  ShieldCheck,
  Camera
} from 'lucide-react';

export default function VehicleInspectionsManagement() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [inspections, setInspections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedInspection, setSelectedInspection] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [adminNotes, setAdminNotes] = useState('');

  useEffect(() => {
    loadInspections();
  }, [filterStatus]);

  const loadInspections = async () => {
    try {
      setLoading(true);
      const res = await api.get('/admin/inspections', {
        params: { status: filterStatus !== 'all' ? filterStatus : undefined },
      });
      if (res.data?.success) {
        setInspections(res.data.data?.data || []);
      }
    } catch (err) {
      console.error('Failed to load inspections:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (id, status) => {
    try {
      setUpdating(true);
      const res = await api.put(`/admin/inspections/${id}/status`, {
        status,
        admin_notes: adminNotes,
      });
      if (res.data?.success) {
        setSelectedInspection(null);
        setAdminNotes('');
        loadInspections();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update inspection status');
    } finally {
      setUpdating(false);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'certified':
      case 'passed':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Certified Roadworthy</span>;
      case 'submitted':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">Under Review</span>;
      case 'failed':
      case 'requires_repair':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">Failed / Repairs Needed</span>;
      default:
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-500/10 text-slate-400 border border-slate-500/20">{status}</span>;
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0f1a] flex font-sans text-slate-200">
      <AdminSidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <AdminHeader onMenuClick={() => setSidebarOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-5">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 uppercase tracking-widest">
                  Driver Fleet Safety
                </span>
                <span className="text-xs text-slate-500">• 360 Roadworthiness</span>
              </div>
              <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
                <ShieldCheck className="w-7 h-7 text-emerald-400" />
                Vehicle Inspections & Certification
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Review driver-submitted vehicle inspection logs, mechanical checklists, and roadworthiness certification.
              </p>
            </div>

            <button
              onClick={loadInspections}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-bold transition border border-white/10"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {/* Filter Bar */}
          <div className="flex items-center gap-2">
            {['all', 'submitted', 'certified', 'passed', 'failed'].map((st) => (
              <button
                key={st}
                onClick={() => setFilterStatus(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition ${
                  filterStatus === st
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-900 border border-white/5 text-slate-400 hover:text-white'
                }`}
              >
                {st === 'all' ? 'All Inspections' : st}
              </button>
            ))}
          </div>

          {/* Table */}
          <div className="bg-slate-900/60 border border-white/10 rounded-2xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/60 border-b border-white/10 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3.5 px-4">Inspection ID</th>
                    <th className="py-3.5 px-4">Driver</th>
                    <th className="py-3.5 px-4">Vehicle Details</th>
                    <th className="py-3.5 px-4">Date Logged</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        Loading vehicle inspection records...
                      </td>
                    </tr>
                  ) : inspections.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        No inspection logs submitted in this category.
                      </td>
                    </tr>
                  ) : (
                    inspections.map((insp) => (
                      <tr key={insp.id} className="hover:bg-white/[0.02] transition">
                        <td className="py-3.5 px-4 font-mono font-bold text-white">#INSP-{insp.id}</td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-white">{insp.driver?.user?.name || 'Driver'}</div>
                          <div className="text-[10px] text-slate-400">{insp.driver?.user?.phone}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-200">
                            {insp.driver?.vehicle ? `${insp.driver.vehicle.make} ${insp.driver.vehicle.model}` : 'Unregistered vehicle'}
                          </div>
                          <div className="text-[10px] text-slate-500">{insp.driver?.vehicle?.plate_number}</div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-slate-400">
                          {new Date(insp.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">{getStatusBadge(insp.status)}</td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => setSelectedInspection(insp)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 font-bold text-xs transition"
                          >
                            Review & Certify
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {/* DETAIL MODAL */}
      {selectedInspection && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-5 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  Inspection #{selectedInspection.id} Review
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Driver: {selectedInspection.driver?.user?.name}
                </p>
              </div>
              <button
                onClick={() => setSelectedInspection(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar text-xs">
              {/* Checklist */}
              <div>
                <div className="font-bold text-slate-400 uppercase text-[10px] mb-2">Submitted Checklist</div>
                <div className="bg-slate-950 p-3 rounded-xl border border-white/5 space-y-1">
                  {selectedInspection.checklist && typeof selectedInspection.checklist === 'object' ? (
                    Object.entries(selectedInspection.checklist).map(([key, val]) => (
                      <div key={key} className="flex justify-between py-1 border-b border-white/5">
                        <span className="text-slate-300 capitalize">{key.replace('_', ' ')}</span>
                        <span className={`font-bold ${val ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {String(val)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <span className="text-slate-500">No checklist items recorded</span>
                  )}
                </div>
              </div>

              {/* Photos */}
              {selectedInspection.photos && selectedInspection.photos.length > 0 && (
                <div>
                  <div className="font-bold text-slate-400 uppercase text-[10px] mb-2">Inspection Photos</div>
                  <div className="grid grid-cols-2 gap-2">
                    {selectedInspection.photos.map((p, idx) => (
                      <a key={idx} href={`/storage/${p}`} target="_blank" rel="noreferrer" className="block rounded-lg overflow-hidden border border-white/10 bg-slate-950">
                        <img src={`/storage/${p}`} alt={`Photo ${idx}`} className="w-full h-24 object-cover" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Admin Notes */}
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Certification Notes
                </label>
                <textarea
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Optional comments or mandatory repair instructions for the driver..."
                  className="w-full bg-slate-950 border border-white/10 rounded-xl p-2.5 text-xs text-white"
                  rows={3}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  disabled={updating}
                  onClick={() => handleUpdateStatus(selectedInspection.id, 'certified')}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition text-xs"
                >
                  {updating ? 'Saving...' : 'Certify Vehicle'}
                </button>
                <button
                  disabled={updating}
                  onClick={() => handleUpdateStatus(selectedInspection.id, 'failed')}
                  className="flex-1 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white font-bold transition text-xs border border-rose-500/30"
                >
                  {updating ? 'Saving...' : 'Reject / Repairs Needed'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
