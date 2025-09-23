// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', function() {
    feather.replace();
    document.getElementById('sales-date').valueAsDate = new Date();
    showTab('billing');
    loadMenuData();
    const newItemNameInput = document.getElementById('new-item-name');
    newItemNameInput.addEventListener('keydown', function(event) {
        if (event.key === 'Enter') {
            event.preventDefault();
            document.getElementById('new-item-price').focus();
        }
    });
    document.getElementById('amount-received').addEventListener('input', calculateChange);
});

// --- GLOBAL STATE ---
let currentBillItems = [];
let menuItemsCache = [];

// --- API HELPER ---
async function apiCall(url, method = 'GET', body = null) {
    const options = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) options.body = JSON.stringify(body);
    try {
        const response = await fetch(url, options);
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
        }
        const contentType = response.headers.get("content-type");
        return (contentType && contentType.includes("application/json")) ? await response.json() : { status: 'success' };
    } catch (error) {
        console.error(`API call failed for ${method} ${url}:`, error);
        alert(`An error occurred: ${error.message}`);
        return null;
    }
}

// --- TAB NAVIGATION ---
function showTab(tabName) {
    ['menu-tab', 'billing-tab', 'sales-tab'].forEach(id => document.getElementById(id).classList.add('hidden'));
    document.getElementById(`${tabName}-tab`).classList.remove('hidden');
    document.querySelectorAll('#nav-buttons .tab-button').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`#nav-buttons button[onclick="showTab('${tabName}')"]`).classList.add('active');
    if (tabName === 'sales') loadSalesData();
}

// --- MENU MANAGEMENT ---
async function loadMenuData() {
    const data = await apiCall('/api/menu');
    if (data) {
        menuItemsCache = data;
        renderMenuItemsTable();
        populateBillingDropdown();
    }
}
function renderMenuItemsTable() {
    const menuList = document.getElementById('menu-items-list');
    menuList.innerHTML = '';
    menuItemsCache.forEach(item => {
        const row = menuList.insertRow();
        row.innerHTML = `<td class="px-4 py-2">${item.name}</td><td class="px-4 py-2">₹${item.price.toFixed(2)}</td><td class="px-4 py-2"><button onclick="deleteMenuItem(${item.id})" class="text-red-600 hover:text-red-800"><i data-feather="trash-2" class="w-4 h-4"></i></button></td>`;
    });
    feather.replace();
}
function populateBillingDropdown() {
    const select = document.getElementById('menu-item-select');
    select.innerHTML = '<option value="">Select an item...</option>';
    menuItemsCache.forEach(item => {
        const option = new Option(`${item.name} - ₹${item.price.toFixed(2)}`, item.id);
        option.dataset.price = item.price;
        option.dataset.name = item.name;
        select.add(option);
    });
}
async function addMenuItem() {
    const nameInput = document.getElementById('new-item-name');
    const priceInput = document.getElementById('new-item-price');
    const name = nameInput.value.trim();
    const price = parseFloat(priceInput.value);
    if (!name || isNaN(price) || price <= 0) {
        alert('Please enter a valid item name and a positive price.'); return;
    }
    const newItem = await apiCall('/api/menu', 'POST', { name, price });
    if (newItem?.status === 'success') {
        [nameInput.value, priceInput.value] = ['', ''];
        nameInput.focus();
        loadMenuData();
    }
}
async function deleteMenuItem(itemId) {
    if (confirm('Are you sure you want to delete this menu item?')) {
        const result = await apiCall(`/api/menu/${itemId}`, 'DELETE');
        if (result?.status === 'success') loadMenuData();
    }
}

// --- BILLING LOGIC ---
function addItemToBill() {
    const select = document.getElementById('menu-item-select');
    const selectedOption = select.options[select.selectedIndex];
    const quantity = parseInt(document.getElementById('item-quantity').value);
    if (!selectedOption.value || isNaN(quantity) || quantity < 1) {
        alert('Please select an item and enter a valid quantity.'); return;
    }
    const itemId = parseInt(selectedOption.value);
    const existingItem = currentBillItems.find(item => item.id === itemId);
    if (existingItem) {
        existingItem.quantity += quantity;
    } else {
        currentBillItems.push({ id: itemId, name: selectedOption.dataset.name, price: parseFloat(selectedOption.dataset.price), quantity });
    }
    renderBillItemsList();
    calculateTotals();
    select.value = '';
    document.getElementById('item-quantity').value = '1';
}
function renderBillItemsList() {
    const itemsList = document.getElementById('bill-items-list');
    itemsList.innerHTML = '';
    currentBillItems.forEach((item, index) => {
        const row = itemsList.insertRow();
        row.innerHTML = `<td class="px-4 py-2">${item.name}</td><td class="px-4 py-2">₹${item.price.toFixed(2)}</td><td class="px-4 py-2">${item.quantity}</td><td class="px-4 py-2 font-medium">₹${(item.price * item.quantity).toFixed(2)}</td><td class="px-4 py-2"><button onclick="removeBillItem(${index})" class="text-red-600 hover:text-red-800"><i data-feather="trash-2" class="w-4 h-4"></i></button></td>`;
    });
    feather.replace();
}
function removeBillItem(index) {
    currentBillItems.splice(index, 1);
    renderBillItemsList();
    calculateTotals();
}
function calculateTotals() {
    const subtotal = currentBillItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const discount = subtotal * (parseFloat(document.getElementById('discount').value) || 0) / 100;
    const total = subtotal - discount;
    document.getElementById('subtotal').textContent = `₹${subtotal.toFixed(2)}`;
    document.getElementById('total').textContent = `₹${total.toFixed(2)}`;
    calculateChange();
}
function calculateChange() {
    const total = parseFloat(document.getElementById('total').textContent.replace('₹', '')) || 0;
    const amountReceived = parseFloat(document.getElementById('amount-received').value) || 0;
    const change = (amountReceived > 0) ? amountReceived - total : 0;
    document.getElementById('change').textContent = `₹${change >= 0 ? change.toFixed(2) : '0.00'}`;
}
async function saveBill() {
    if (currentBillItems.length === 0) {
        alert('Please add at least one item to the bill.'); return;
    }
    const billData = {
        customerName: document.getElementById('customer-name').value.trim() || 'Walk-in Customer',
        paymentMethod: document.querySelector('input[name="payment-method"]:checked').value,
        items: currentBillItems.map(item => ({ name: item.name, price: item.price, quantity: item.quantity })),
        total: parseFloat(document.getElementById('total').textContent.replace('₹', ''))
    };
    const result = await apiCall('/api/bills', 'POST', billData);
    if (result?.status === 'success') {
        alert(`Bill #${result.bill_id} saved successfully!`);
        resetBillingForm();
    }
}
function resetBillingForm() {
    currentBillItems = [];
    renderBillItemsList();
    ['customer-name', 'discount', 'amount-received'].forEach(id => document.getElementById(id).value = (id === 'discount') ? '0' : '');
    document.querySelector('input[name="payment-method"][value="cash"]').checked = true;
    calculateTotals();
}
document.getElementById('discount').addEventListener('input', calculateTotals);

// --- SALES REPORTING ---
async function loadSalesData() {
    const date = document.getElementById('sales-date').value;
    if (!date) return;
    const salesData = await apiCall(`/api/sales?date=${date}`);
    if (!salesData) return;

    let totalSales = 0, cashSales = 0;
    salesData.forEach(bill => {
        totalSales += bill.total;
        if (bill.paymentMethod === 'cash') cashSales += bill.total;
    });
    document.getElementById('total-sales').textContent = `₹${totalSales.toFixed(2)}`;
    document.getElementById('cash-sales').textContent = `₹${cashSales.toFixed(2)}`;
    document.getElementById('upi-sales').textContent = `₹${(totalSales - cashSales).toFixed(2)}`;
    
    const salesList = document.getElementById('sales-list');
    salesList.innerHTML = '';
    salesData.forEach(bill => {
        // --- CORRECTED: Format items into two separate lists ---
        const itemNamesHtml = bill.items.map(item => item.name).join('<br>');
        const itemQuantitiesHtml = bill.items.map(item => item.quantity).join('<br>');

        const row = salesList.insertRow();
        row.innerHTML = `
            <td class="px-4 py-2 align-top">${bill.id}</td>
            <td class="px-4 py-2 align-top">${bill.time}</td>
            <td class="px-4 py-2 align-top">${bill.customerName}</td>
            <td class="px-4 py-2 align-top sales-items-col">${itemNamesHtml}</td>
            <td class="px-4 py-2 align-top sales-items-col">${itemQuantitiesHtml}</td>
            <td class="px-4 py-2 align-top"><span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${bill.paymentMethod === 'cash' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}">${bill.paymentMethod.toUpperCase()}</span></td>
            <td class="px-4 py-2 align-top font-medium">₹${bill.total.toFixed(2)}</td>`;
    });
    feather.replace();
}

async function exportSalesReport() {
    const date = document.getElementById('sales-date').value;
    if (!date) { alert('Please select a date to export the report.'); return; }
    const salesData = await apiCall(`/api/sales?date=${date}`);
    if (!salesData || salesData.length === 0) { alert('No sales data to export for the selected date.'); return; }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    doc.setFontSize(18); doc.setTextColor('#991b1b');
    doc.text('ZAIKA NATION - Daily Sales Report', 105, 15, { align: 'center' });
    doc.setFontSize(12); doc.setTextColor(0, 0, 0);
    doc.text(`Date: ${new Date(date + 'T00:00:00').toLocaleDateString('en-GB')}`, 105, 22, { align: 'center' });

    let totalSales = salesData.reduce((sum, bill) => sum + bill.total, 0);
    let cashSales = salesData.filter(b=>b.paymentMethod==='cash').reduce((sum, bill) => sum + bill.total, 0);
    
    doc.setFontSize(14); doc.text('Summary', 14, 40);
    doc.setFontSize(12);
    doc.text(`Total Sales: ₹${totalSales.toFixed(2)}`, 20, 50);
    doc.text(`Cash Payments: ₹${cashSales.toFixed(2)}`, 20, 56);
    doc.text(`UPI Payments: ₹${(totalSales - cashSales).toFixed(2)}`, 20, 62);
    
    // --- CORRECTED: Format items into two separate strings for two columns ---
    const tableBody = salesData.map(bill => {
        const itemNamesString = bill.items.map(item => item.name).join('\n');
        const itemQuantitiesString = bill.items.map(item => item.quantity).join('\n');
        return [bill.id, bill.time, bill.customerName, itemNamesString, itemQuantitiesString, bill.paymentMethod.toUpperCase(), bill.total.toFixed(2)];
    });

    doc.autoTable({
        startY: 75,
        head: [['Bill ID', 'Time', 'Customer', 'Item Name(s)', 'Qty', 'Payment', 'Total (₹)']],
        body: tableBody,
        theme: 'grid',
        headStyles: { fillColor: [153, 27, 27] },
    });
    
    doc.save(`Sales_Report_${date}.pdf`);
}