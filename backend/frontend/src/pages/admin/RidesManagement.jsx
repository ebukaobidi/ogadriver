import React, { useState, useEffect } from 'react';
import AdminSidebar from '../../components/AdminSidebar';
import AdminHeader from '../../components/AdminHeader';
import api from '../../api/axios';
import {
  Car,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  Clock,
  Eye,
  AlertTriangle,
  User,
  MapPin,
  Calendar,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  Shield,
  Activity,
  Send,
  Navigation,
  Wind,
  VolumeX,
  Dog,
  UserCheck,
  Building2,
  RefreshCw,
  X
} from 'lucide-react';

export default function RidesManagement() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [rides, setRides] = useState([]);
  const [metrics, setMetrics] = useState({
    total_rides: 0,
    active_trips: 0,
    pending_dispatch: 0,
    completed_rides: 0,
    cancelled_rides: 0,
    total_gmv: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterPreference, setFilterPreference] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Selected ride for detail view
  const [selectedRide, setSelectedRide] = useState(null);

  // Driver dispatch modal state
  const [dispatchModalRide, setDispatchModalRide] = useState(null);
  const [availableDrivers, setAvailableDrivers] = useState([]);
  const [loadingDrivers, setLoadingDrivers] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [dispatchSuccess, setDispatchSuccess] = useState('');

  useEffect(() => {
    loadRides();
  }, [currentPage, filterStatus, filterPreference]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadRides();
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const loadRides = async () => {
    try {
      setLoading(true);
      const params = {
        page: currentPage,
        status: filterStatus !== 'all' ? filterStatus : undefined,
        preference: filterPreference !== 'all' ? filterPreference : undefined,
        search: searchTerm.trim() || undefined,
      };

      const res = await api.get('/admin/rides', { params });
      if (res.data?.success) {
        setRides(res.data.data?.data || []);
        setTotalPages(res.data.data?.last_page || 1);
        if (res.data.metrics) {
          setMetrics(res.data.metrics);
        }
      }
    } catch (err) {
      console.error('Failed to load rides:', err);
    } finally {
      setLoading(false);
    }
  };

  const openDispatchModal = async (ride) => {
    setDispatchModalRide(ride);
    setDispatchSuccess('');
    try {
      setLoadingDrivers(true);
      const res = await api.get('/admin/rides/available-drivers');
      if (res.data?.success) {
        setAvailableDrivers(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load drivers:', err);
    } finally {
      setLoadingDrivers(false);
    }
  };

  const handleAssignDriver = async (driverId) => {
    if (!dispatchModalRide) return;
    try {
      setDispatching(true);
      const res = await api.post(`/admin/rides/${dispatchModalRide.id}/assign-driver`, {
        driver_id: driverId,
      });
      if (res.data?.success) {
        setDispatchSuccess(res.data.message || 'Driver dispatched successfully!');
        setTimeout(() => {
          setDispatchModalRide(null);
          loadRides();
        }, 1200);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to assign driver.');
    } finally {
      setDispatching(false);
    }
  };

  const handleUpdateStatus = async (rideId, newStatus) => {
    if (!window.confirm(`Are you sure you want to change this ride to ${newStatus}?`)) return;
    try {
      const res = await api.put(`/admin/rides/${rideId}/status`, { status: newStatus });
      if (res.data?.success) {
        loadRides();
        if (selectedRide?.id === rideId) {
          setSelectedRide({ ...selectedRide, status: newStatus });
        }
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update status');
    }
  };

  const formatNgn = (val) => {
    return '₦' + Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'in_progress':
      case 'started':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20">Trip In Progress</span>;
      case 'accepted':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Driver Assigned</span>;
      case 'pending':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">Awaiting Driver</span>;
      case 'completed':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-teal-500/10 text-teal-300 border border-teal-500/20">Completed</span>;
      case 'cancelled':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">Cancelled</span>;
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
          {/* Header Title Banner */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-5">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 uppercase tracking-widest">
                  Mobile Live Dispatch
                </span>
                <span className="text-xs text-slate-500">• Real-Time Passenger Rides</span>
              </div>
              <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
                <Car className="w-7 h-7 text-emerald-400" />
                Ride Dispatch & Bookings
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Monitor on-demand passenger requests, ride preferences, live chauffeur assignments, and completed fares.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => loadRides()}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-bold transition border border-white/10"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh Live Feed
              </button>
            </div>
          </div>

          {/* Metric Cards Row */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-4">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Rides</div>
              <div className="text-2xl font-black text-white mt-1">{metrics.total_rides}</div>
              <div className="text-[10px] text-slate-500 mt-1">Lifetime trips</div>
            </div>

            <div className="bg-slate-900/60 border border-blue-500/20 rounded-2xl p-4">
              <div className="text-[10px] font-bold text-blue-400 uppercase tracking-wider">Active Trips</div>
              <div className="text-2xl font-black text-blue-300 mt-1">{metrics.active_trips}</div>
              <div className="text-[10px] text-slate-500 mt-1">En-route / In progress</div>
            </div>

            <div className="bg-slate-900/60 border border-amber-500/20 rounded-2xl p-4">
              <div className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Awaiting Driver</div>
              <div className="text-2xl font-black text-amber-300 mt-1">{metrics.pending_dispatch}</div>
              <div className="text-[10px] text-slate-500 mt-1">Pending dispatch</div>
            </div>

            <div className="bg-slate-900/60 border border-emerald-500/20 rounded-2xl p-4">
              <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">Completed</div>
              <div className="text-2xl font-black text-emerald-300 mt-1">{metrics.completed_rides}</div>
              <div className="text-[10px] text-slate-500 mt-1">Safely concluded</div>
            </div>

            <div className="bg-slate-900/60 border border-rose-500/20 rounded-2xl p-4">
              <div className="text-[10px] font-bold text-rose-400 uppercase tracking-wider">Cancelled</div>
              <div className="text-2xl font-black text-rose-300 mt-1">{metrics.cancelled_rides}</div>
              <div className="text-[10px] text-slate-500 mt-1">Aborted requests</div>
            </div>

            <div className="bg-slate-900/60 border border-emerald-500/30 bg-emerald-500/5 rounded-2xl p-4">
              <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">Total Ride GMV</div>
              <div className="text-xl font-black text-emerald-300 mt-1">{formatNgn(metrics.total_gmv)}</div>
              <div className="text-[10px] text-slate-500 mt-1">Settled fare volume</div>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="bg-slate-900/80 border border-white/10 rounded-2xl p-4 flex flex-col md:flex-row items-center gap-3">
            {/* Search */}
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by passenger name, phone, driver, pickup, or destination..."
                className="w-full bg-slate-950/70 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* Status Pills */}
            <div className="flex items-center gap-1 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
              {['all', 'pending', 'accepted', 'in_progress', 'completed', 'cancelled'].map((status) => (
                <button
                  key={status}
                  onClick={() => {
                    setFilterStatus(status);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition whitespace-nowrap ${
                    filterStatus === status
                      ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : 'bg-slate-800/60 text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {status === 'all' ? 'All Rides' : status.replace('_', ' ')}
                </button>
              ))}
            </div>

            {/* Ride Preference Filter */}
            <div className="w-full md:w-auto">
              <select
                value={filterPreference}
                onChange={(e) => {
                  setFilterPreference(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-emerald-500"
              >
                <option value="all">All Preferences</option>
                <option value="ac">❄️ AC Preferred</option>
                <option value="quiet">🤫 Quiet Ride</option>
                <option value="petFriendly">🐾 Pet Friendly</option>
                <option value="femaleDriverOnly">👩 Female Driver</option>
                <option value="corporateAccount">🏢 Corporate Account</option>
              </select>
            </div>
          </div>

          {/* Rides Table */}
          <div className="bg-slate-900/60 border border-white/10 rounded-2xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/60 border-b border-white/10 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3.5 px-4">Trip ID / Time</th>
                    <th className="py-3.5 px-4">Passenger</th>
                    <th className="py-3.5 px-4">Route & Stops</th>
                    <th className="py-3.5 px-4">Ride Preferences</th>
                    <th className="py-3.5 px-4">Tier & Fare</th>
                    <th className="py-3.5 px-4">Assigned Driver</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-500">
                        <div className="flex items-center justify-center gap-2">
                          <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                          <span>Loading on-demand rides...</span>
                        </div>
                      </td>
                    </tr>
                  ) : rides.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-500">
                        No rides match the current filters or search criteria.
                      </td>
                    </tr>
                  ) : (
                    rides.map((ride) => (
                      <tr key={ride.id} className="hover:bg-white/[0.02] transition">
                        {/* ID / Time */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono font-bold text-white">#RIDE-{ride.id}</div>
                          <div className="text-[10px] text-slate-500">
                            {ride.created_at ? new Date(ride.created_at).toLocaleDateString() : 'N/A'} •{' '}
                            {ride.created_at ? new Date(ride.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                          </div>
                          {ride.security_pin && (
                            <span className="inline-block mt-1 font-mono text-[9px] bg-slate-800 text-emerald-400 px-1.5 py-0.5 rounded border border-white/5">
                              PIN: {ride.security_pin}
                            </span>
                          )}
                        </td>

                        {/* Passenger */}
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-white truncate max-w-[140px]">{ride.passenger?.name}</div>
                          <div className="text-[10px] text-slate-400">{ride.passenger?.phone}</div>
                          {ride.ride_preferences?.corporateAccount && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-bold text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20 mt-0.5">
                              <Building2 className="w-2.5 h-2.5" /> Corporate
                            </span>
                          )}
                        </td>

                        {/* Route */}
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="flex items-start gap-1.5 mb-1">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 mt-1 shrink-0" />
                            <span className="text-slate-300 truncate text-[11px] font-medium" title={ride.pickup_location}>
                              {ride.pickup_location}
                            </span>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-rose-400 mt-1 shrink-0" />
                            <span className="text-slate-300 truncate text-[11px] font-medium" title={ride.dropoff_location}>
                              {ride.dropoff_location}
                            </span>
                          </div>
                          {ride.stops && ride.stops.length > 0 && (
                            <div className="text-[10px] text-amber-400 mt-0.5">
                              +{ride.stops.length} stop(s)
                            </div>
                          )}
                        </td>

                        {/* Ride Preferences */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1 max-w-[180px]">
                            {ride.ride_preferences?.ac && (
                              <span className="inline-flex items-center gap-1 text-[10px] bg-sky-500/10 text-sky-300 border border-sky-500/20 px-1.5 py-0.5 rounded" title="Air Conditioning Preferred">
                                <Wind className="w-2.5 h-2.5" /> AC
                              </span>
                            )}
                            {ride.ride_preferences?.quiet && (
                              <span className="inline-flex items-center gap-1 text-[10px] bg-purple-500/10 text-purple-300 border border-purple-500/20 px-1.5 py-0.5 rounded" title="Quiet Ride (No Chatting)">
                                <VolumeX className="w-2.5 h-2.5" /> Quiet
                              </span>
                            )}
                            {ride.ride_preferences?.petFriendly && (
                              <span className="inline-flex items-center gap-1 text-[10px] bg-amber-500/10 text-amber-300 border border-amber-500/20 px-1.5 py-0.5 rounded" title="Pet Friendly">
                                <Dog className="w-2.5 h-2.5" /> Pets
                              </span>
                            )}
                            {ride.ride_preferences?.femaleDriverOnly && (
                              <span className="inline-flex items-center gap-1 text-[10px] bg-pink-500/10 text-pink-300 border border-pink-500/20 px-1.5 py-0.5 rounded" title="Female Driver Only">
                                <UserCheck className="w-2.5 h-2.5" /> Female Driver
                              </span>
                            )}
                            {!ride.ride_preferences?.ac &&
                              !ride.ride_preferences?.quiet &&
                              !ride.ride_preferences?.petFriendly &&
                              !ride.ride_preferences?.femaleDriverOnly && (
                                <span className="text-[10px] text-slate-500">Standard</span>
                              )}
                          </div>
                        </td>

                        {/* Tier & Fare */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-bold text-white text-sm">{formatNgn(ride.agreed_rate)}</div>
                          <div className="text-[10px] text-slate-400 capitalize">{ride.vehicle_type} Class</div>
                          <div className="text-[9px] text-slate-500 uppercase">{ride.payment_method}</div>
                        </td>

                        {/* Driver */}
                        <td className="py-3.5 px-4">
                          {ride.driver ? (
                            <div>
                              <div className="font-bold text-white">{ride.driver.name}</div>
                              <div className="text-[10px] text-slate-400">{ride.driver.phone}</div>
                              <div className="text-[9px] text-emerald-400">★ {ride.driver.rating?.toFixed(1)}</div>
                            </div>
                          ) : (
                            <button
                              onClick={() => openDispatchModal(ride)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold text-[11px] transition inline-flex items-center gap-1"
                            >
                              <Send className="w-3 h-3" />
                              Dispatch Driver
                            </button>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {getStatusBadge(ride.status)}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setSelectedRide(ride)}
                              title="View Route Details"
                              className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {ride.status === 'pending' && (
                              <button
                                onClick={() => openDispatchModal(ride)}
                                title="Assign Driver"
                                className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 transition"
                              >
                                <Send className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {ride.status !== 'completed' && ride.status !== 'cancelled' && (
                              <button
                                onClick={() => handleUpdateStatus(ride.id, 'completed')}
                                title="Mark Completed"
                                className="p-1.5 rounded-lg bg-teal-500/20 text-teal-300 hover:bg-teal-500 hover:text-slate-950 transition"
                              >
                                <CheckCircle className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {ride.status !== 'cancelled' && ride.status !== 'completed' && (
                              <button
                                onClick={() => handleUpdateStatus(ride.id, 'cancelled')}
                                title="Cancel Ride"
                                className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500 hover:text-white transition"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="p-4 border-t border-white/5 flex items-center justify-between text-xs text-slate-400">
                <div>
                  Page <span className="font-bold text-white">{currentPage}</span> of{' '}
                  <span className="font-bold text-white">{totalPages}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-white"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-white"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* DISPATCH DRIVER MODAL */}
      {dispatchModalRide && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-5 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Send className="w-4 h-4 text-emerald-400" />
                  Dispatch Driver to Ride #{dispatchModalRide.id}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Route: {dispatchModalRide.pickup_location} → {dispatchModalRide.dropoff_location}
                </p>
              </div>
              <button
                onClick={() => setDispatchModalRide(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {dispatchSuccess ? (
              <div className="p-8 text-center">
                <CheckCircle className="w-12 h-12 text-emerald-400 mx-auto mb-3 animate-bounce" />
                <h4 className="text-white font-bold text-lg mb-1">{dispatchSuccess}</h4>
                <p className="text-xs text-slate-400">Driver notified and dispatch confirmed.</p>
              </div>
            ) : (
              <div className="p-5 space-y-4">
                <div className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                  Available Verified Drivers ({availableDrivers.length})
                </div>

                {loadingDrivers ? (
                  <div className="py-8 text-center text-slate-400 text-xs">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-400" />
                    Locating verified drivers...
                  </div>
                ) : availableDrivers.length === 0 ? (
                  <div className="py-6 text-center text-slate-500 text-xs">
                    No verified drivers currently listed. Drivers can register or complete vetting via driver portal.
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto divide-y divide-white/5 space-y-2 pr-1 custom-scrollbar">
                    {availableDrivers.map((driver) => (
                      <div
                        key={driver.id}
                        className="p-3 rounded-xl bg-slate-950/60 border border-white/5 flex items-center justify-between hover:border-emerald-500/30 transition"
                      >
                        <div>
                          <div className="font-bold text-white text-xs flex items-center gap-2">
                            {driver.name}
                            <span className="text-[10px] text-emerald-400">★ {driver.rating?.toFixed(1)}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">{driver.phone}</div>
                          <div className="text-[10px] text-slate-500 mt-0.5">{driver.vehicle}</div>
                        </div>

                        <button
                          disabled={dispatching}
                          onClick={() => handleAssignDriver(driver.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition disabled:opacity-50"
                        >
                          {dispatching ? 'Assigning...' : 'Assign'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* RIDE DETAILS MODAL */}
      {selectedRide && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl">
            <div className="p-5 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Car className="w-5 h-5 text-emerald-400" />
                  Ride #{selectedRide.id} Full Details
                </h3>
                <span className="text-xs text-slate-400">
                  Created {selectedRide.created_at ? new Date(selectedRide.created_at).toLocaleString() : ''}
                </span>
              </div>
              <button
                onClick={() => setSelectedRide(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto custom-scrollbar">
              {/* Route Waypoints */}
              <div className="bg-slate-950/60 border border-white/5 rounded-xl p-4 space-y-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Route & Waypoints</div>
                <div className="flex items-start gap-3">
                  <div className="w-3 h-3 rounded-full bg-emerald-400 mt-1 shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold text-emerald-400 uppercase">Pickup Address</div>
                    <div className="text-sm font-semibold text-white">{selectedRide.pickup_location}</div>
                    {selectedRide.pickup_latitude && (
                      <div className="text-[10px] text-slate-500 font-mono">
                        GPS: {selectedRide.pickup_latitude}, {selectedRide.pickup_longitude}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-3 h-3 rounded-full bg-rose-400 mt-1 shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold text-rose-400 uppercase">Destination Address</div>
                    <div className="text-sm font-semibold text-white">{selectedRide.dropoff_location}</div>
                    {selectedRide.dropoff_latitude && (
                      <div className="text-[10px] text-slate-500 font-mono">
                        GPS: {selectedRide.dropoff_latitude}, {selectedRide.dropoff_longitude}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Ride Preferences Card */}
              <div className="bg-slate-950/60 border border-white/5 rounded-xl p-4">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  Requested Ride Preferences (Mobile Booking)
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-300">
                    <Wind className={`w-4 h-4 ${selectedRide.ride_preferences?.ac ? 'text-sky-400' : 'text-slate-600'}`} />
                    <span>Air Conditioning: <strong>{selectedRide.ride_preferences?.ac ? 'Yes' : 'Standard'}</strong></span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-300">
                    <VolumeX className={`w-4 h-4 ${selectedRide.ride_preferences?.quiet ? 'text-purple-400' : 'text-slate-600'}`} />
                    <span>Quiet Ride: <strong>{selectedRide.ride_preferences?.quiet ? 'Silent Cabin' : 'Standard'}</strong></span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-300">
                    <Dog className={`w-4 h-4 ${selectedRide.ride_preferences?.petFriendly ? 'text-amber-400' : 'text-slate-600'}`} />
                    <span>Pet Friendly: <strong>{selectedRide.ride_preferences?.petFriendly ? 'Yes' : 'No'}</strong></span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-300">
                    <UserCheck className={`w-4 h-4 ${selectedRide.ride_preferences?.femaleDriverOnly ? 'text-pink-400' : 'text-slate-600'}`} />
                    <span>Female Driver: <strong>{selectedRide.ride_preferences?.femaleDriverOnly ? 'Required' : 'Any'}</strong></span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-300 col-span-2">
                    <Building2 className={`w-4 h-4 ${selectedRide.ride_preferences?.corporateAccount ? 'text-blue-400' : 'text-slate-600'}`} />
                    <span>Corporate Account: <strong>{selectedRide.ride_preferences?.corporateAccount ? 'Bill to Corporate' : 'Individual'}</strong></span>
                  </div>
                </div>
              </div>

              {/* Financial & Vehicle Details */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-slate-950/60 border border-white/5 rounded-xl p-3">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Agreed Fare</div>
                  <div className="text-lg font-black text-emerald-400 mt-1">{formatNgn(selectedRide.agreed_rate)}</div>
                  <div className="text-[10px] text-slate-500 uppercase">Payment: {selectedRide.payment_method}</div>
                </div>

                <div className="bg-slate-950/60 border border-white/5 rounded-xl p-3">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Vehicle Class</div>
                  <div className="text-lg font-black text-white capitalize mt-1">{selectedRide.vehicle_type}</div>
                  <div className="text-[10px] text-slate-500">Security PIN: {selectedRide.security_pin || 'Auto'}</div>
                </div>
              </div>

              {/* Passenger & Driver Contacts */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-slate-950/60 border border-white/5 rounded-xl p-3">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Passenger</div>
                  <div className="font-bold text-white mt-1">{selectedRide.passenger?.name}</div>
                  <div className="text-slate-400">{selectedRide.passenger?.phone}</div>
                  <div className="text-slate-500 text-[10px] truncate">{selectedRide.passenger?.email}</div>
                </div>

                <div className="bg-slate-950/60 border border-white/5 rounded-xl p-3">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Assigned Driver</div>
                  {selectedRide.driver ? (
                    <div>
                      <div className="font-bold text-white mt-1">{selectedRide.driver.name}</div>
                      <div className="text-slate-400">{selectedRide.driver.phone}</div>
                      <div className="text-emerald-400 text-[10px]">★ {selectedRide.driver.rating?.toFixed(1)}</div>
                    </div>
                  ) : (
                    <div className="text-amber-400 mt-1 font-bold">Not Yet Assigned</div>
                  )}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-white/10 flex justify-end gap-2 bg-slate-950">
              <button
                onClick={() => setSelectedRide(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-white font-bold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
