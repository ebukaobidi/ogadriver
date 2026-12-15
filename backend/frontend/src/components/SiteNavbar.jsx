import React, { useState, useEffect } from 'react';
import { Building2, Cpu, Shield, Lock, User, LogOut, Menu, X, MapPin, Bell, Award, Download } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { authService } from '../api/auth';
import api from '../api/axios';
import LanguageSwitcher from './LanguageSwitcher';

const SiteNavbar = () => {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [user, setUser] = useState(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [showNotifications, setShowNotifications] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        const checkAuth = () => {
            const authStatus = authService.isAuthenticated();
            const userData = authService.getUser();
            setIsAuthenticated(authStatus);
            setUser(userData);
        };

        checkAuth();

        // Listen for storage changes (for multi-tab login/logout)
        window.addEventListener('storage', checkAuth);
        return () => window.removeEventListener('storage', checkAuth);
    }, []);

    const fetchNotifications = async () => {
        try {
            const response = await api.get('/notifications');
            if (response.data.status === 'success') {
                setNotifications(response.data.data.notifications || []);
                setUnreadCount(response.data.data.unread_count || 0);
            }
        } catch (err) {
            console.error('Failed to fetch notifications:', err);
        }
    };

    useEffect(() => {
        if (isAuthenticated) {
            fetchNotifications();
            const interval = setInterval(fetchNotifications, 30000);
            return () => clearInterval(interval);
        }
    }, [isAuthenticated]);

    const handleMarkAsRead = async (id) => {
        try {
            await api.post(`/notifications/${id}/read`);
            fetchNotifications();
        } catch (err) {
            console.error(err);
        }
    };

    const handleTriggerInstall = () => {
        if (window.__pwaDeferredPrompt) {
            window.__pwaDeferredPrompt.prompt();
            window.__pwaDeferredPrompt.userChoice.then(() => {
                window.__pwaDeferredPrompt = null;
            });
        } else {
            alert("To install OgaDriver on your phone:\n1. Tap your browser menu (the 3 dots ⋮ at the top right)\n2. Select 'Install app' or 'Add to Home screen'\n3. Tap 'Install' — done!");
        }
    };

    const handleEnterGrid = () => {
        if (isAuthenticated) {
            navigate('/dashboard');
        } else {
            navigate('/login');
        }
    };

    const handleLogout = () => {
        setDropdownOpen(false);
        authService.logout();
    };

    return (
        <header className="sticky top-0 z-50 w-full border-b border-slate-800 bg-corporateNavy/95 backdrop-blur-md">
            <div className="mx-auto flex max-w-7xl h-20 items-center justify-between px-4 sm:px-6 lg:px-8">
                {/* Logo */}
                <a href="/" className="flex items-center gap-3 group shrink-0">
                    <svg className="w-11 h-11 sm:w-12 sm:h-12 shrink-0 transition-transform group-hover:scale-105" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <circle cx="50" cy="50" r="42" stroke="#1cd188" strokeWidth="7"/>
                        <circle cx="50" cy="38" r="11" fill="white"/>
                        <path d="M26 69 C26 54, 74 54, 74 69" stroke="white" strokeWidth="7" strokeLinecap="round"/>
                        <path d="M38 78 Q50 86 62 78" stroke="#1cd188" strokeWidth="5" strokeLinecap="round"/>
                    </svg>
                    <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                            <span className="text-xl sm:text-2xl font-black tracking-tight text-white font-sans">
                                Oga<span className="text-brandMint">Driver</span>
                            </span>
                            <span className="text-xs font-bold text-white border-2 border-brandMint rounded-md px-1.5 py-0.2 select-none">
                                .ng
                            </span>
                        </div>
                        <span className="text-[8.5px] font-bold text-slate-400 tracking-wider font-mono">
                            SAFE, CERTIFIED DRIVERS FOR YOUR CAR
                        </span>
                    </div>
                </a>

                {/* Desktop Navigation Links */}
                <nav className="hidden lg:flex items-center gap-8 text-sm font-medium text-slate-300">
                    <a href="#apps" className="transition-colors hover:text-brandMint flex items-center gap-1.5">
                        <Download className="w-4 h-4 text-brandMint" /> Mobile Apps
                    </a>
                    <a href="#about" className="transition-colors hover:text-brandMint flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-brandMint" /> About Us
                    </a>
                    <a href="#employers" className="transition-colors hover:text-brandMint">For Employers / Drivers</a>
                    <a href="#security" className="transition-colors hover:text-brandMint flex items-center gap-1.5">
                        <Shield className="w-4 h-4 text-brandMint" /> Security Walls
                    </a>
                    <a href="/driving-schools" className="transition-colors hover:text-brandMint flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-brandMint" /> Driving Schools
                    </a>
                </nav>

                {/* Mobile Menu Button (Always Visible on Mobile/Tablet) */}
                <div className="flex items-center lg:hidden">
                    <button
                        type="button"
                        aria-label="Toggle Menu"
                        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                        className="flex items-center justify-center rounded-xl border border-brandMint/40 bg-slate-900/90 p-2.5 text-brandMint hover:bg-slate-800 hover:text-white transition-all shadow-md"
                    >
                        {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                    </button>
                </div>
            </div>

            {/* Mobile Menu */}
            {mobileMenuOpen && (
                <div className="lg:hidden border-t border-slate-800 bg-corporateNavy/95 backdrop-blur-md">
                    <nav className="px-6 py-4 space-y-4">
                        <a href="#apps" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-slate-300 hover:text-brandMint">Mobile Apps</a>
                        <a href="#about" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-slate-300 hover:text-brandMint">About Us</a>
                        <a href="#employers" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-slate-300 hover:text-brandMint">For Employers / Drivers</a>
                        <a href="#security" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-slate-300 hover:text-brandMint">Security Walls</a>
                        <a href="/driving-schools" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-slate-300 hover:text-brandMint">Driving Schools</a>
                        <div className="pt-4 border-t border-slate-800 grid grid-cols-2 gap-3">
                            <a
                                href="/download/partner"
                                download="OgaDriver-Partner.apk"
                                className="flex items-center justify-center gap-2 rounded-lg border border-brandMint/40 bg-brandMint/10 px-4 py-3 text-xs font-bold text-brandMint"
                            >
                                <Download className="w-4 h-4" />
                                <span>Partner App</span>
                            </a>
                            <a
                                href="/download/hirer"
                                download="OgaDriver-RideHire.apk"
                                className="flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-brandMint to-emerald-500 px-4 py-3 text-xs font-bold text-corporateNavy"
                            >
                                <Download className="w-4 h-4" />
                                <span>Ride / Hire App</span>
                            </a>
                        </div>
                    </nav>
                </div>
            )}
        </header>
    );
};

export default SiteNavbar;
