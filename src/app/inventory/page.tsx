'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Item, Category, Department, STANDARD_UNITS } from '@/types/inventory';
import QuickDeductModal from '@/components/QuickDeductModal';
import QuickRestockModal from '@/components/QuickRestockModal';
import CategoryManageModal from '@/components/CategoryManageModal';
import {
  BorrowReturnView,
  TransferView,
  StockCountView,
  LocationsView,
  PurchaseRequestsView,
  ReorderPointsView
} from '@/components/inventory/InventorySubViews';
import {
  Search,
  Plus,
  Boxes,
  AlertTriangle,
  Scissors,
  PackagePlus,
  Pencil,
  Trash2,
  X,
  MapPin,
  CheckCircle2,
  QrCode,
  Tag,
  RefreshCw,
  ChevronRight,
  Filter,
  Upload,
  ImageIcon,
  ArrowLeftRight,
  Truck,
  ClipboardCheck,
  FileSpreadsheet,
  LayoutGrid
} from 'lucide-react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { useAuth } from '@/lib/auth-context';

function InventoryContent() {
  const { can } = useAuth();
  const searchParams = useSearchParams();
  const currentTab = (searchParams.get('tab') || searchParams.get('filter') || 'dashboard').toLowerCase();
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedLocation, setSelectedLocation] = useState<string>('ALL');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [selectedItemForDeduct, setSelectedItemForDeduct] = useState<Item | null>(null);
  const [selectedItemForRestock, setSelectedItemForRestock] = useState<Item | null>(null);

  // New Item Form State
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    categoryId: '',
    currentStock: 10,
    minStock: 5,
    unit: 'Pcs',
    location: '',
    price: 0,
    cost: 0,
    imageUrl: '',
    isForSale: false,
    note: '',
    isBorrowable: false
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>, isEdit: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (PNG, JPG, WebP)');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        if (isEdit) {
          setEditingItem(prev => prev ? { ...prev, imageUrl: dataUrl } : null);
        } else {
          setFormData(prev => ({ ...prev, imageUrl: dataUrl }));
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const fetchItems = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/items');
      const data = await res.json();
      const loadedItems = data.items || [];
      const loadedCats = data.categories || [];
      setItems(loadedItems);
      setCategories(loadedCats);
      setDepartments(data.departments || []);

      if (loadedCats.length > 0) {
        setFormData(prev => ({
          ...prev,
          categoryId: prev.categoryId && loadedCats.some((c: Category) => c.id === prev.categoryId) ? prev.categoryId : loadedCats[0].id
        }));
      }
    } catch (err) {
      console.error('Error fetching inventory:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSaveNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.code.trim() || !formData.name.trim() || !formData.unit.trim()) {
      setFormError('Please fill in required fields (Code, Item Name, Unit)');
      return;
    }

    try {
      const res = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to add item');
      }

      setItems(prev => [data.item, ...prev]);
      setIsAddModalOpen(false);
      setFormData({
        code: '',
        name: '',
        categoryId: categories.length > 0 ? categories[0].id : '',
        currentStock: 10,
        minStock: 5,
        unit: 'Pcs',
        location: '',
        price: 0,
        cost: 0,
        imageUrl: '',
        isForSale: false,
        note: '',
        isBorrowable: false
      });
      showToast(`Added item "${data.item.name}" successfully`);
    } catch (err: any) {
      setFormError(err.message);
    }
  };

  const handleSaveEditItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    try {
      const res = await fetch(`/api/items/${editingItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingItem)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update item');
      }

      setItems(prev => prev.map(i => (i.id === data.item.id ? data.item : i)));
      setEditingItem(null);
      showToast(`Updated "${data.item.name}" successfully`);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteItem = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete item "${name}" from the system?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/items/${id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete item');
      }

      setItems(prev => prev.filter(i => i.id !== id));
      showToast(`Item "${name}" deleted successfully`);
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Unique Locations
  const locations = useMemo(() => {
    return Array.from(new Set(items.map(i => i.location?.trim()).filter(Boolean))) as string[];
  }, [items]);

  // Filter items
  const filtered = useMemo(() => {
    return items.filter(item => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        (item.location && item.location.toLowerCase().includes(q));

      const matchesCategory = selectedCategory === 'ALL' || item.categoryId === selectedCategory;
      const matchesLocation = selectedLocation === 'ALL' || item.location === selectedLocation;
      const matchesLowStock = !lowStockOnly || item.currentStock <= item.minStock;

      return matchesSearch && matchesCategory && matchesLocation && matchesLowStock;
    });
  }, [items, searchQuery, selectedCategory, selectedLocation, lowStockOnly]);

  const toggleSelectAll = () => {
    if (selectedItemIds.length === filtered.length && filtered.length > 0) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds(filtered.map(i => i.id));
    }
  };

  const toggleSelectItem = (id: string) => {
    setSelectedItemIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const lowStockCount = useMemo(() => {
    return items.filter(i => i.currentStock <= i.minStock).length;
  }, [items]);

  // Export the currently filtered stock list to Excel
  const handleExportExcel = () => {
    if (filtered.length === 0) return;

    const showCost = can('finance:cost:read');
    const categoryName = (id: string) => categories.find(c => c.id === id)?.name || '-';
    const stockStatus = (item: Item) =>
      item.currentStock <= 0 ? 'Out of Stock' : item.currentStock <= item.minStock ? 'Low Stock' : 'In Stock';

    const rows = filtered.map((item, idx) => {
      const row: Record<string, string | number> = {
        'No.': idx + 1,
        SKU: item.code,
        'Item Description': item.name,
        Category: categoryName(item.categoryId),
        Location: item.location || '-',
        'In Stock': item.currentStock,
        Unit: item.unit,
        'Safety Threshold': item.minStock,
        Status: stockStatus(item),
        'Price (THB)': item.price ?? 0
      };
      if (showCost) row['Cost (THB)'] = item.cost ?? 0;
      row['Stock Value (THB)'] = (item.price ?? 0) * item.currentStock;
      row['POS Sale'] = item.isForSale ? 'Yes' : 'No';
      row['Last Updated'] = item.updatedAt ? new Date(item.updatedAt).toLocaleString('en-GB') : '-';
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const headers = Object.keys(rows[0]);
    worksheet['!cols'] = headers.map(h => ({
      wch: h === 'Item Description' ? 40 : h === 'Category' || h === 'Last Updated' ? 22 : Math.max(10, h.length + 2)
    }));
    worksheet['!autofilter'] = { ref: worksheet['!ref'] as string };

    const totalQty = filtered.reduce((sum, i) => sum + i.currentStock, 0);
    const totalValue = filtered.reduce((sum, i) => sum + (i.price ?? 0) * i.currentStock, 0);
    const summary = XLSX.utils.aoa_to_sheet([
      ['Inventory Stock Balance Report'],
      ['Generated At', new Date().toLocaleString('en-GB')],
      ['Search Filter', searchQuery.trim() || 'All'],
      ['Category Filter', selectedCategory === 'ALL' ? 'All Categories' : categoryName(selectedCategory)],
      ['Location Filter', selectedLocation === 'ALL' ? 'All Locations' : selectedLocation],
      ['Low Stock Only', lowStockOnly ? 'Yes' : 'No'],
      [],
      ['Total Items', filtered.length],
      ['In Stock', filtered.filter(i => stockStatus(i) === 'In Stock').length],
      ['Low Stock', filtered.filter(i => stockStatus(i) === 'Low Stock').length],
      ['Out of Stock', filtered.filter(i => stockStatus(i) === 'Out of Stock').length],
      ['Total Quantity On Hand', totalQty],
      ['Total Stock Value (THB)', totalValue]
    ]);
    summary['!cols'] = [{ wch: 26 }, { wch: 30 }];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Stock Balance');
    XLSX.utils.book_append_sheet(workbook, summary, 'Summary');

    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `Inventory_Stock_Balance_${stamp}.xlsx`);
    showToast(`Exported ${filtered.length} items to Excel`);
  };

  return (
    <div className="space-y-4">
      
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-zinc-900 text-white px-3.5 py-2 rounded-lg shadow-lg flex items-center gap-2 text-xs font-medium border border-zinc-800 animate-in fade-in slide-in-from-top-2 duration-150">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-1">
        <div>
          <h1 className="text-base sm:text-lg font-bold text-[#1A1A1A] tracking-tight flex items-center gap-2">
            <Boxes className="w-5 h-5 text-[#1F4D3A]" />
            <span>Inventory & Stock</span>
          </h1>
          <p className="text-xs text-[#6B6560] mt-0.5">
            Track inventory balances, manage items, storage locations, and low stock thresholds.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {(currentTab === 'all' || currentTab === 'dashboard') && can('label:print') && (
            <Link
              href="/print-qr"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E0D8] bg-white hover:bg-[#F7F4EF] text-[#1A1A1A] text-xs font-medium transition"
            >
              <QrCode className="w-3.5 h-3.5 text-[#6B6560]" />
              <span>Print QR Labels</span>
            </Link>
          )}

          {(currentTab === 'all' || currentTab === 'dashboard') && can('inventory:item:create') && (
            <button
              onClick={() => setIsCategoryModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E0D8] bg-white hover:bg-[#F7F4EF] text-[#1A1A1A] text-xs font-medium transition"
            >
              <Tag className="w-3.5 h-3.5 text-[#6B6560]" />
              <span>Manage Categories</span>
            </button>
          )}

          {(currentTab === 'all' || currentTab === 'dashboard') && can('inventory:item:create') && (
            <button
              onClick={() => {
                if (categories.length > 0 && !formData.categoryId) {
                  setFormData(prev => ({ ...prev, categoryId: categories[0].id }));
                }
                setIsAddModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#183D2E] text-white text-xs font-medium transition active:scale-98"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
          )}

          <button
            onClick={fetchItems}
            title="Refresh Data"
            className="p-2 rounded-lg border border-[#E5E0D8] bg-white hover:bg-[#F7F4EF] text-[#6B6560] transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Sub-tabs Navigation for Inventory */}
      <div className="flex items-center gap-1.5 overflow-x-auto bg-white p-1.5 rounded-xl border border-[#E5E0D8] shadow-2xs">
        <Link
          href="/inventory"
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
            currentTab === 'dashboard'
              ? 'bg-[#E6F5EF] text-[#1F4D3A] shadow-2xs'
              : 'text-[#6B6560] hover:text-[#1A1A1A] hover:bg-[#F7F4EF]'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>Dashboard</span>
        </Link>
        <Link
          href="/inventory?tab=all"
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
            currentTab === 'all'
              ? 'bg-[#E6F5EF] text-[#1F4D3A] shadow-2xs'
              : 'text-[#6B6560] hover:text-[#1A1A1A] hover:bg-[#F7F4EF]'
          }`}
        >
          <Boxes className="w-3.5 h-3.5" />
          <span>Item Master</span>
        </Link>
        <Link
          href="/inventory?tab=borrow"
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
            currentTab === 'borrow'
              ? 'bg-[#E6F5EF] text-[#1F4D3A] shadow-2xs'
              : 'text-[#6B6560] hover:text-[#1A1A1A] hover:bg-[#F7F4EF]'
          }`}
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>Borrow & Return</span>
        </Link>
        <Link
          href="/inventory?tab=transfer"
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
            currentTab === 'transfer'
              ? 'bg-[#E6F5EF] text-[#1F4D3A] shadow-2xs'
              : 'text-[#6B6560] hover:text-[#1A1A1A] hover:bg-[#F7F4EF]'
          }`}
        >
          <Truck className="w-3.5 h-3.5" />
          <span>Transfer</span>
        </Link>
        <Link
          href="/inventory?tab=stock-count"
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
            currentTab === 'stock-count'
              ? 'bg-[#E6F5EF] text-[#1F4D3A] shadow-2xs'
              : 'text-[#6B6560] hover:text-[#1A1A1A] hover:bg-[#F7F4EF]'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5" />
          <span>Stock Count</span>
        </Link>
        <Link
          href="/inventory?tab=locations"
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
            currentTab === 'locations'
              ? 'bg-[#E6F5EF] text-[#1F4D3A] shadow-2xs'
              : 'text-[#6B6560] hover:text-[#1A1A1A] hover:bg-[#F7F4EF]'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Locations</span>
        </Link>
        <Link
          href="/inventory?tab=pr"
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
            currentTab === 'pr'
              ? 'bg-[#E6F5EF] text-[#1F4D3A] shadow-2xs'
              : 'text-[#6B6560] hover:text-[#1A1A1A] hover:bg-[#F7F4EF]'
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Purchase Requests</span>
        </Link>
        <Link
          href="/inventory?tab=low"
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
            currentTab === 'low'
              ? 'bg-[#E6F5EF] text-[#1F4D3A] shadow-2xs'
              : 'text-[#6B6560] hover:text-[#1A1A1A] hover:bg-[#F7F4EF]'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
          <span>Reorder Points</span>
        </Link>
      </div>

      {currentTab === 'borrow' && (
        <BorrowReturnView items={items} departments={departments} />
      )}

      {currentTab === 'transfer' && (
        <TransferView items={items} />
      )}

      {currentTab === 'stock-count' && (
        <StockCountView items={items} />
      )}

      {currentTab === 'locations' && (
        <LocationsView />
      )}

      {currentTab === 'pr' && (
        <PurchaseRequestsView items={items} />
      )}

      {currentTab === 'low' && (
        <ReorderPointsView items={items} onQuickRestock={(it) => setSelectedItemForRestock(it)} />
      )}

      {(currentTab === 'all' || currentTab === 'dashboard') && (
        <>
        {/* Filter & Toolbar */}
      <div className="bg-white p-3 rounded-lg border border-[#E5E0D8] flex flex-col sm:flex-row gap-2.5 items-center justify-between">
        {/* Search input */}
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[#6B6560]" />
          <input
            type="text"
            placeholder="Search items, SKU, storage location..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F7F4EF] border border-[#E5E0D8] rounded-lg text-[#1A1A1A] placeholder:text-[#6B6560] focus:outline-none focus:border-[#1F4D3A]"
          />
        </div>

        {/* Categories, Filter Controls & View Switcher */}
        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto">
          <select
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="px-2.5 py-1.5 bg-white border border-[#E5E0D8] rounded-lg text-xs font-medium text-[#1A1A1A] focus:outline-none focus:border-[#1F4D3A]"
          >
            <option value="ALL">All Categories ({items.length})</option>
            {categories.map(cat => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={selectedLocation}
            onChange={e => setSelectedLocation(e.target.value)}
            className="px-2.5 py-1.5 bg-white border border-[#E5E0D8] rounded-lg text-xs font-medium text-[#1A1A1A] focus:outline-none focus:border-[#1F4D3A]"
          >
            <option value="ALL">All Locations ({locations.length})</option>
            {locations.map(loc => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <button
            onClick={() => setLowStockOnly(!lowStockOnly)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition flex items-center gap-1.5 whitespace-nowrap ${
              lowStockOnly
                ? 'bg-[#FEF0C7] text-[#B54708] border-[#B54708]/30'
                : 'bg-white text-[#6B6560] border-[#E5E0D8] hover:bg-[#F7F4EF]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-[#B54708]" />
            <span>Low Stock ({lowStockCount})</span>
          </button>

          {can('report:export') && (
            <button
              onClick={handleExportExcel}
              disabled={loading || filtered.length === 0}
              title="Export the items currently shown to Excel"
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#1F4D3A]/30 bg-[#E8F0EB] text-[#1F4D3A] hover:bg-[#d9e8de] transition flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel ({filtered.length})</span>
            </button>
          )}

        </div>
      </div>

      {/* ENTERPRISE DATA TABLE */}
        <div className="rounded-lg border border-[#E5E0D8] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F7F4EF] border-b border-[#E5E0D8] text-[#6B6560] font-medium text-[11px]">
                <tr>
                  <th className="py-2.5 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={selectedItemIds.length === filtered.length && filtered.length > 0}
                      onChange={toggleSelectAll}
                      className="rounded border-[#E5E0D8] text-[#1F4D3A] focus:ring-[#1F4D3A] cursor-pointer"
                      title="Select all items"
                    />
                  </th>
                  <th className="py-2.5 px-3 w-40">Photo & SKU</th>
                  <th className="py-2.5 px-3 min-w-[200px]">Item Description</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell w-36">Category</th>
                  <th className="py-2.5 px-3 hidden md:table-cell w-36">Location</th>
                  <th className="py-2.5 px-3 hidden lg:table-cell w-24 text-right">Price</th>
                  <th className="py-2.5 px-3 w-32">Status</th>
                  <th className="py-2.5 px-3 w-28 text-right">In Stock</th>
                  <th className="py-2.5 px-3 w-28 text-right">Safety Threshold</th>
                  <th className="py-2.5 px-3 w-40 text-right">Actions</th>
                </tr>
              </thead>

              {/* SKELETON LOADING STATE */}
              {loading ? (
                <tbody className="divide-y divide-[#E5E0D8]">
                  {[1, 2, 3, 4, 5, 6].map(n => (
                    <tr key={n} className="animate-pulse">
                      <td className="py-2.5 px-3 text-center"><div className="h-4 w-4 bg-[#E5E0D8] rounded mx-auto"></div></td>
                      <td className="py-2.5 px-3"><div className="h-[80px] w-28 bg-[#E5E0D8] rounded-xl"></div></td>
                      <td className="py-2.5 px-3"><div className="h-3.5 w-44 bg-[#E5E0D8] rounded"></div></td>
                      <td className="py-2.5 px-3 hidden sm:table-cell"><div className="h-3.5 w-24 bg-[#E5E0D8]/60 rounded"></div></td>
                      <td className="py-2.5 px-3 hidden md:table-cell"><div className="h-3.5 w-20 bg-[#E5E0D8]/60 rounded"></div></td>
                      <td className="py-2.5 px-3 hidden lg:table-cell text-right"><div className="h-3.5 w-12 bg-[#E5E0D8] rounded ml-auto"></div></td>
                      <td className="py-2.5 px-3"><div className="h-4 w-16 bg-[#E5E0D8] rounded"></div></td>
                      <td className="py-2.5 px-3 text-right"><div className="h-3.5 w-10 bg-[#E5E0D8] rounded ml-auto"></div></td>
                      <td className="py-2.5 px-3 text-right"><div className="h-3.5 w-10 bg-[#E5E0D8] rounded ml-auto"></div></td>
                      <td className="py-2.5 px-3 text-right"><div className="h-6 w-24 bg-[#E5E0D8] rounded ml-auto"></div></td>
                    </tr>
                  ))}
                </tbody>
              ) : filtered.length === 0 ? (
                <tbody>
                  <tr>
                    <td colSpan={10} className="py-14 text-center text-[#6B6560]">
                      <Boxes className="w-8 h-8 mx-auto text-[#6B6560]/40 mb-2" />
                      <p className="font-medium text-[#1A1A1A] text-xs">No inventory items found</p>
                      <p className="text-[11px] text-[#6B6560] mt-0.5">Try adjusting your search query or reset category filter</p>
                    </td>
                  </tr>
                </tbody>
              ) : (
                <tbody className="divide-y divide-[#E5E0D8]/70">
                  {filtered.map(item => {
                    const isLow = item.currentStock <= item.minStock;
                    const isOut = item.currentStock <= 0;
                    const cat = categories.find(c => c.id === item.categoryId);

                    return (
                      <tr key={item.id} className="hover:bg-[#F7F4EF]/70 transition">
                        
                        {/* Checkbox */}
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={selectedItemIds.includes(item.id)}
                            onChange={() => toggleSelectItem(item.id)}
                            className="rounded border-[#E5E0D8] text-[#1F4D3A] focus:ring-[#1F4D3A] cursor-pointer"
                          />
                        </td>

                        {/* SKU & 80x80px Photo Thumbnail */}
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            {item.imageUrl ? (
                              <div className="w-[80px] h-[80px] rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center p-1 shrink-0 shadow-2xs">
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-[80px] h-[80px] object-contain rounded-lg"
                                />
                              </div>
                            ) : (
                              <div className="w-[80px] h-[80px] rounded-xl bg-slate-100 border border-slate-200 text-slate-400 flex flex-col items-center justify-center shrink-0">
                                <Boxes className="w-6 h-6 text-slate-400 mb-1" />
                                <span className="text-[9px] font-mono text-slate-400 font-medium">No Image</span>
                              </div>
                            )}
                            <span className="font-mono text-xs font-bold text-[#111827]">{item.code}</span>
                          </div>
                        </td>

                        {/* Item Name & Details */}
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-sm text-[#1A1A1A] leading-tight">
                            {item.name}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-[#6B6560] mt-1">
                            {item.isForSale && (
                              <span className="text-[#0B6B4F] font-mono bg-emerald-50 px-1.5 py-0.5 rounded border border-[#0B6B4F]/20">[POS Sale]</span>
                            )}
                            {item.isBorrowable && (
                              <span className="text-blue-700 font-medium bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">Borrowable</span>
                            )}
                            {item.note && (
                              <span className="truncate max-w-xs">• {item.note}</span>
                            )}
                          </div>
                        </td>

                        {/* Category */}
                        <td className="py-2.5 px-3 hidden sm:table-cell text-[#6B6560] whitespace-nowrap text-[11px]">
                          {cat?.name || 'General'}
                        </td>

                        {/* Location */}
                        <td className="py-2.5 px-3 hidden md:table-cell text-[#6B6560] whitespace-nowrap text-[11px]">
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#6B6560] shrink-0" />
                            <span className="truncate">{item.location || 'Main Storage'}</span>
                          </span>
                        </td>

                        {/* Price / Cost (font-mono) */}
                        <td className="py-2.5 px-3 hidden lg:table-cell text-right whitespace-nowrap font-mono text-xs text-[#1A1A1A]">
                          {item.price ? `฿${item.price.toFixed(2)}` : '-'}
                        </td>

                        {/* Muted Status Badge with thin border & dot */}
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {isOut ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-medium bg-[#FEE4E2] text-[#B42318] border border-[#B42318]/20">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#B42318]"></span>
                              <span>Out of Stock</span>
                            </span>
                          ) : isLow ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-medium bg-[#FEF0C7] text-[#B54708] border border-[#B54708]/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#B54708]"></span>
                              <span>Low Stock</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-medium bg-[#E8F0EB] text-[#1F4D3A] border border-[#1F4D3A]/20">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#027A48]"></span>
                              <span>In Stock</span>
                            </span>
                          )}
                        </td>

                        {/* Current Stock (font-mono) */}
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <span className={`font-mono text-xs font-bold ${isLow ? 'text-[#B54708]' : 'text-[#1A1A1A]'}`}>
                            {item.currentStock}
                          </span>
                          <span className="text-[10px] text-[#6B6560] ml-1">
                            {item.unit}
                          </span>
                        </td>

                        {/* Safety Stock / Min Threshold */}
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <span className="font-mono text-xs text-[#6B6560]">
                            {item.minStock} {item.unit}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            {can('inventory:stock:restock') && (
                              <button
                                onClick={() => setSelectedItemForRestock(item)}
                                className="px-2 py-1 bg-white hover:bg-[#F7F4EF] text-[#1F4D3A] rounded text-[10px] font-medium border border-[#E5E0D8] transition"
                                title="Receive Stock"
                              >
                                +In
                              </button>
                            )}

                            {can('inventory:stock:issue') && (
                              <button
                                onClick={() => setSelectedItemForDeduct(item)}
                                disabled={isOut}
                                className="px-2 py-1 bg-[#C45C26] hover:bg-[#A84B1E] disabled:opacity-40 text-white rounded text-[10px] font-medium transition"
                                title="Issue Stock"
                              >
                                Issue
                              </button>
                            )}

                            {can('inventory:item:update') && (
                              <button
                                onClick={() => setEditingItem(item)}
                                className="p-1 rounded text-[#6B6560] hover:text-[#1A1A1A] hover:bg-[#F7F4EF] transition"
                                title="Edit"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {can('inventory:item:delete') && (
                              <button
                                onClick={() => handleDeleteItem(item.id, item.name)}
                                className="p-1 rounded text-[#6B6560] hover:text-[#B42318] hover:bg-[#FEE4E2] transition"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              )}
            </table>
          </div>

          {/* Footer info */}
          <div className="p-2.5 bg-[#F7F4EF] border-t border-[#E5E0D8] text-[11px] text-[#6B6560] flex items-center justify-between">
            <span>Showing {filtered.length} of {items.length} items</span>
            <span className="font-mono text-[#6B6560]">School Inventory ERP</span>
          </div>
        </div>
        </>
      )}

      {/* ADD ITEM MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-lg rounded-xl border border-[#E5E0D8] overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-[#1F4D3A] text-white px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-semibold text-sm flex items-center gap-2">
                <Plus className="w-4 h-4 text-white/80" />
                <span>Add New Item / Equipment</span>
              </h2>
              <button onClick={() => setIsAddModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNewItem} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              {formError && (
                <div className="bg-rose-50 text-rose-700 p-2.5 rounded-lg text-xs border border-rose-200">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    Item Code / SKU *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. A4-DOUBLE or 8850029..."
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full font-mono bg-zinc-50 border border-zinc-200 rounded-lg p-2 focus:ring-1 focus:ring-zinc-400"
                  />
                  <p className="text-[10px] text-zinc-400 mt-0.5">
                    * Used for Barcode / QR Code generation
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-medium text-zinc-700">
                      Category *
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsCategoryModalOpen(true)}
                      className="text-[11px] text-zinc-600 hover:text-zinc-900 font-medium underline"
                    >
                      + Manage Categories
                    </button>
                  </div>
                  <select
                    value={formData.categoryId}
                    onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg p-2 font-medium focus:ring-1 focus:ring-zinc-400"
                  >
                    {categories.length === 0 ? (
                      <option value="">-- No categories available --</option>
                    ) : (
                      categories.map(c => (
                        <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-zinc-700 mb-1">
                  Item Name / Description *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Double A A4 Paper 80gsm"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-lg p-2 focus:ring-1 focus:ring-zinc-400"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    Initial Stock
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.currentStock}
                    onChange={(e) => setFormData({ ...formData, currentStock: parseInt(e.target.value) || 0 })}
                    className="w-full font-mono bg-zinc-50 border border-zinc-200 rounded-lg p-2 text-center"
                  />
                </div>

                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    Min Stock Threshold
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.minStock}
                    onChange={(e) => setFormData({ ...formData, minStock: parseInt(e.target.value) || 0 })}
                    className="w-full font-mono bg-zinc-50 border border-zinc-200 rounded-lg p-2 text-center"
                  />
                </div>

                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    Unit *
                  </label>
                  <select
                    value={(STANDARD_UNITS as readonly string[]).includes(formData.unit) ? formData.unit : 'Other'}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData({ ...formData, unit: val === 'Other' ? '' : val });
                    }}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg p-2 text-center font-medium focus:ring-1 focus:ring-zinc-400"
                  >
                    {STANDARD_UNITS.map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                    <option value="Other">Other (Custom)...</option>
                  </select>
                  {!(STANDARD_UNITS as readonly string[]).includes(formData.unit) && (
                    <input
                      type="text"
                      placeholder="Enter custom unit..."
                      value={formData.unit}
                      onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                      className="w-full mt-1.5 bg-white border border-zinc-300 rounded-lg p-1.5 text-center text-xs"
                      required
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block font-medium text-zinc-700 mb-1">
                  Storage Location / Shelf
                </label>
                <input
                  type="text"
                  placeholder="e.g. Cabinet A Floor 2, Science Lab"
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-lg p-2"
                />
              </div>

              {/* Item Photo / Equipment Image Upload */}
              <div>
                <label className="block font-medium text-zinc-700 mb-1">
                  Item Photo / Equipment Image
                </label>
                {formData.imageUrl ? (
                  <div className="flex items-center gap-3 p-2.5 bg-zinc-50 border border-zinc-200 rounded-lg">
                    <img
                      src={formData.imageUrl}
                      alt="Item preview"
                      className="w-16 h-16 object-contain rounded-lg border border-zinc-200 shrink-0 shadow-2xs bg-white p-1"
                    />
                    <div className="flex-1 text-xs">
                      <p className="font-semibold text-zinc-800">Photo attached</p>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, imageUrl: '' })}
                        className="text-[11px] text-red-600 hover:text-red-700 font-medium mt-1 flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove Photo</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="border-2 border-dashed border-zinc-200 hover:border-[#0B6B4F] rounded-lg p-3.5 flex flex-col items-center justify-center gap-1 cursor-pointer bg-zinc-50/60 hover:bg-zinc-50 transition">
                    <Upload className="w-5 h-5 text-zinc-400" />
                    <span className="text-[11px] text-zinc-600 font-medium">Click to select photo (PNG, JPG, WebP)</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageFileChange(e, false)}
                    />
                  </label>
                )}
              </div>

              <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200 space-y-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isForSale"
                    checked={formData.isForSale}
                    onChange={e => setFormData({ ...formData, isForSale: e.target.checked })}
                    className="rounded text-zinc-900 focus:ring-zinc-500"
                  />
                  <label htmlFor="isForSale" className="font-medium text-zinc-800">
                    Available for School Store (POS)
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">
                      Selling Price (THB)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.25"
                      placeholder="0.00"
                      value={formData.price || ''}
                      onChange={e => setFormData({ ...formData, price: Number(e.target.value) || 0 })}
                      className="w-full font-mono bg-white border border-zinc-200 rounded-lg p-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">
                      Cost Price (THB)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.25"
                      placeholder="0.00"
                      value={formData.cost || ''}
                      onChange={e => setFormData({ ...formData, cost: Number(e.target.value) || 0 })}
                      className="w-full font-mono bg-white border border-zinc-200 rounded-lg p-2"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isBorrowable"
                  checked={formData.isBorrowable}
                  onChange={(e) => setFormData({ ...formData, isBorrowable: e.target.checked })}
                  className="rounded text-zinc-900 focus:ring-zinc-500"
                />
                <label htmlFor="isBorrowable" className="text-zinc-700 font-medium">
                  Borrowable Equipment (e.g. Projector, HDMI Cable, Key)
                </label>
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 py-2 rounded-lg border border-[#E5E0D8] text-xs font-medium text-[#6B6560] hover:bg-[#F7F4EF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#183D2E] text-xs font-medium text-white"
                >
                  Save New Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT ITEM MODAL */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-lg rounded-xl border border-[#E5E0D8] overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-[#1F4D3A] text-white px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-semibold text-sm flex items-center gap-2">
                <Pencil className="w-4 h-4 text-white/80" />
                <span>Edit Item: {editingItem.name}</span>
              </h2>
              <button onClick={() => setEditingItem(null)} className="text-white/80 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditItem} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#1A1A1A] mb-1">Item Code / SKU</label>
                  <input
                    type="text"
                    value={editingItem.code}
                    onChange={(e) => setEditingItem({ ...editingItem, code: e.target.value })}
                    className="w-full font-mono bg-[#F7F4EF] border border-[#E5E0D8] rounded-lg p-2 text-[#1A1A1A]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1A1A1A] mb-1">Category</label>
                  <select
                    value={editingItem.categoryId}
                    onChange={(e) => setEditingItem({ ...editingItem, categoryId: e.target.value })}
                    className="w-full bg-[#F7F4EF] border border-[#E5E0D8] rounded-lg p-2 font-medium text-[#1A1A1A]"
                  >
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#1A1A1A] mb-1">Item Name / Description</label>
                <input
                  type="text"
                  value={editingItem.name}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  className="w-full bg-[#F7F4EF] border border-[#E5E0D8] rounded-lg p-2 text-[#1A1A1A]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-[#1A1A1A] mb-1">Current Stock</label>
                  <input
                    type="number"
                    value={editingItem.currentStock}
                    onChange={(e) => setEditingItem({ ...editingItem, currentStock: parseInt(e.target.value) || 0 })}
                    className="w-full font-mono bg-[#F7F4EF] border border-[#E5E0D8] rounded-lg p-2 text-center text-[#1A1A1A]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1A1A1A] mb-1">Min Stock Threshold</label>
                  <input
                    type="number"
                    value={editingItem.minStock}
                    onChange={(e) => setEditingItem({ ...editingItem, minStock: parseInt(e.target.value) || 0 })}
                    className="w-full font-mono bg-[#F7F4EF] border border-[#E5E0D8] rounded-lg p-2 text-center text-[#1A1A1A]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1A1A1A] mb-1">Unit</label>
                  <select
                    value={(STANDARD_UNITS as readonly string[]).includes(editingItem.unit) ? editingItem.unit : 'Other'}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditingItem({ ...editingItem, unit: val === 'Other' ? '' : val });
                    }}
                    className="w-full bg-[#F7F4EF] border border-[#E5E0D8] rounded-lg p-2 text-center font-medium text-[#1A1A1A]"
                  >
                    {STANDARD_UNITS.map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                    <option value="Other">Other (Custom)...</option>
                  </select>
                  {!(STANDARD_UNITS as readonly string[]).includes(editingItem.unit) && (
                    <input
                      type="text"
                      placeholder="Enter custom unit..."
                      value={editingItem.unit}
                      onChange={(e) => setEditingItem({ ...editingItem, unit: e.target.value })}
                      className="w-full mt-1.5 bg-white border border-[#E5E0D8] rounded-lg p-1.5 text-center text-xs text-[#1A1A1A]"
                      required
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#1A1A1A] mb-1">Storage Location / Shelf</label>
                <input
                  type="text"
                  value={editingItem.location || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, location: e.target.value })}
                  className="w-full bg-[#F7F4EF] border border-[#E5E0D8] rounded-lg p-2 text-[#1A1A1A]"
                />
              </div>

              {/* Item Photo / Equipment Image Upload */}
              <div>
                <label className="block font-medium text-[#1A1A1A] mb-1">
                  Item Photo / Equipment Image
                </label>
                {editingItem.imageUrl ? (
                  <div className="flex items-center gap-3 p-2.5 bg-[#F7F4EF] border border-[#E5E0D8] rounded-lg">
                    <img
                      src={editingItem.imageUrl}
                      alt="Item preview"
                      className="w-16 h-16 object-contain rounded-lg border border-[#E5E0D8] shrink-0 shadow-2xs bg-white p-1"
                    />
                    <div className="flex-1 text-xs">
                      <p className="font-semibold text-[#1A1A1A]">Photo attached</p>
                      <button
                        type="button"
                        onClick={() => setEditingItem({ ...editingItem, imageUrl: '' })}
                        className="text-[11px] text-red-600 hover:text-red-700 font-medium mt-1 flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove Photo</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="border-2 border-dashed border-[#E5E0D8] hover:border-[#0B6B4F] rounded-lg p-3.5 flex flex-col items-center justify-center gap-1 cursor-pointer bg-white hover:bg-[#F7F4EF] transition">
                    <Upload className="w-5 h-5 text-[#6B6560]" />
                    <span className="text-[11px] text-[#6B6560] font-medium">Click to select photo (PNG, JPG, WebP)</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageFileChange(e, true)}
                    />
                  </label>
                )}
              </div>

              <div className="p-3 bg-[#F7F4EF] rounded-lg border border-[#E5E0D8] space-y-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="editIsForSale"
                    checked={Boolean(editingItem.isForSale)}
                    onChange={e => setEditingItem({ ...editingItem, isForSale: e.target.checked })}
                    className="rounded text-[#1F4D3A] focus:ring-[#1F4D3A]"
                  />
                  <label htmlFor="editIsForSale" className="font-medium text-[#1A1A1A]">
                    Available for School Store (POS)
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B6560] mb-0.5">
                      Selling Price (THB)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.25"
                      placeholder="0.00"
                      value={editingItem.price || ''}
                      onChange={e => setEditingItem({ ...editingItem, price: Number(e.target.value) || 0 })}
                      className="w-full font-mono bg-white border border-[#E5E0D8] rounded-lg p-2 text-[#1A1A1A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B6560] mb-0.5">
                      Cost Price (THB)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.25"
                      placeholder="0.00"
                      value={editingItem.cost || ''}
                      onChange={e => setEditingItem({ ...editingItem, cost: Number(e.target.value) || 0 })}
                      className="w-full font-mono bg-white border border-[#E5E0D8] rounded-lg p-2 text-[#1A1A1A]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="flex-1 py-2 rounded-lg border border-[#E5E0D8] text-xs font-medium text-[#6B6560] hover:bg-[#F7F4EF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#183D2E] text-xs font-medium text-white"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALS */}
      <QuickDeductModal
        item={selectedItemForDeduct}
        departments={departments}
        isOpen={Boolean(selectedItemForDeduct)}
        onClose={() => setSelectedItemForDeduct(null)}
        onSuccess={(updated) => {
          setItems(prev => prev.map(i => (i.id === updated.id ? updated : i)));
          showToast(`Issued "${updated.name}" successfully`);
        }}
      />

      <QuickRestockModal
        item={selectedItemForRestock}
        departments={departments}
        isOpen={Boolean(selectedItemForRestock)}
        onClose={() => setSelectedItemForRestock(null)}
        onSuccess={(updated, qty) => {
          setItems(prev => prev.map(i => (i.id === updated.id ? updated : i)));
          showToast(`Received "${updated.name}" (+${qty}) successfully`);
        }}
      />

      <CategoryManageModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        categories={categories}
        onUpdated={() => fetchItems()}
      />

      {/* Floating Bulk Action Bar */}
      {selectedItemIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#1F4D3A] text-white px-5 py-3 rounded-2xl shadow-2xl border border-[#1F4D3A]/40 flex items-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-white text-[#1F4D3A] font-mono text-xs font-bold flex items-center justify-center">
              {selectedItemIds.length}
            </span>
            <span className="text-xs font-medium">
              Items Selected ({selectedItemIds.length} items)
            </span>
          </div>

          <div className="h-4 w-px bg-white/20" />

          {can('label:print') && (
            <Link
              href={`/print-qr?ids=${selectedItemIds.join(',')}`}
              className="px-3.5 py-1.5 rounded-xl bg-white text-[#1F4D3A] font-bold text-xs hover:bg-[#F7F4EF] transition flex items-center gap-1.5 shadow-sm active:scale-95"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Print QR Labels</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setSelectedItemIds([])}
            className="text-xs text-white/75 hover:text-white underline cursor-pointer"
          >
            Deselect All
          </button>
        </div>
      )}

    </div>
  );
}

export default function InventoryPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-[#6B6560]">Loading Inventory...</div>}>
      <InventoryContent />
    </Suspense>
  );
}

