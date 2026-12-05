// Константы для CSS-классов
const CLASS_LOW_STOCK = 'low-stock';

let currentUser = null;
let cart = []; // Массив для хранения товаров в корзине

document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    loadProducts();

    // Обработчики фильтров
    document.getElementById('search-input').addEventListener('input', loadProducts);
    document.getElementById('category-select').addEventListener('change', loadProducts);
    document.getElementById('sort-select').addEventListener('change', loadProducts);

    // Авторизация
    document.getElementById('login-btn').addEventListener('click', login);
    document.getElementById('logout-btn').addEventListener('click', logout);

    // Корзина
    document.getElementById('cart-btn').addEventListener('click', toggleCart);
    document.getElementById('close-cart').addEventListener('click', toggleCart);
    document.getElementById('checkout-btn').addEventListener('click', checkout);
});

// Проверка авторизации при загрузке
async function checkAuth() {
    const res = await fetch('/api/me');
    const data = await res.json();
    
    if (data.user) {
        currentUser = data.user;
        document.getElementById('auth-block').classList.add('hidden');
        document.getElementById('user-info').classList.remove('hidden');
        document.getElementById('user-name').textContent = `${currentUser.first_name} ${currentUser.last_name} (${currentUser.role_name})`;
    } else {
        document.getElementById('auth-block').classList.remove('hidden');
        document.getElementById('user-info').classList.add('hidden');
    }
}

// Авторизация
async function login() {
    const loginValue = document.getElementById('login-input').value;
    if (!loginValue) return alert('Введите логин');

    const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login: loginValue })
    });
    
    const data = await res.json();
    if (data.success) {
        checkAuth();
    } else {
        alert(data.message);
    }
}

// Выход
async function logout() {
    await fetch('/api/logout');
    currentUser = null;
    cart = []; // Очищаем корзину при выходе
    updateCartUI();
    checkAuth();
}

// Загрузка товаров с учетом фильтров
async function loadProducts() {
    const search = document.getElementById('search-input').value;
    const category = document.getElementById('category-select').value;
    const sort = document.getElementById('sort-select').value;
    
    const url = new URL('/api/products', window.location.origin);
    if (search) url.searchParams.append('search', search);
    if (category !== 'all') url.searchParams.append('category', category);
    if (sort) url.searchParams.append('sort', sort);

    const res = await fetch(url);
    const products = await res.json();
    
    renderProducts(products);
}

// Отрисовка карточек товаров
function renderProducts(products) {
    const grid = document.getElementById('products-grid');
    grid.innerHTML = '';

    products.forEach(product => {
        const card = document.createElement('div');
        card.className = 'product-card';
        
        // Подсветка красным, если остаток <= 3
        if (product.total_stock <= 3) {
            card.classList.add(CLASS_LOW_STOCK);
        }

        card.innerHTML = `
            <div>
                <h3>${product.name}</h3>
                <p class="price">${product.price} руб.</p>
                <p class="stock">В наличии: ${product.total_stock} шт.</p>
                <p style="font-size: 12px; color: #555;">${product.description || ''}</p>
            </div>
            <button class="btn accent add-to-cart" 
                    data-name="${product.name}" 
                    data-price="${product.price}" 
                    data-stock="${product.total_stock}">
                В корзину
            </button>
        `;
        grid.appendChild(card);
    });

    // Вешаем обработчики на кнопки "В корзину"
    document.querySelectorAll('.add-to-cart').forEach(btn => {
        btn.addEventListener('click', (e) => {
            // Только авторизованный пользователь может добавить в корзину
            if (!currentUser) {
                alert('Для добавления в корзину необходимо авторизоваться!');
                return;
            }
            const name = e.target.dataset.name;
            const price = parseFloat(e.target.dataset.price);
            const stock = parseInt(e.target.dataset.stock);
            addToCart(name, price, stock);
        });
    });
}

// Логика корзины
function addToCart(name, price, stock) {
    // Проверяем, есть ли уже этот товар в корзине
    const existing = cart.find(item => item.name === name);
    
    if (existing) {
        if (existing.quantity < stock) {
            existing.quantity++;
        } else {
            alert('Больше нет на складе!');
        }
    } else {
        cart.push({ name, price, quantity: 1, maxStock: stock });
    }
    updateCartUI();
}

function updateCartUI() {
    document.getElementById('cart-count').textContent = cart.reduce((sum, item) => sum + item.quantity, 0);
    
    const container = document.getElementById('cart-items');
    container.innerHTML = '';
    let totalSum = 0;

    if (cart.length === 0) {
        container.innerHTML = '<p>Корзина пуста</p>';
    } else {
        cart.forEach((item, index) => {
            const itemTotal = item.price * item.quantity;
            totalSum += itemTotal;
            
            const div = document.createElement('div');
            div.style.display = 'flex';
            div.style.justifyContent = 'space-between';
            div.style.marginBottom = '10px';
            div.innerHTML = `
                <span>${item.name} (x${item.quantity})</span>
                <span>${itemTotal} руб. <button class="btn" style="padding: 2px 8px; margin-left: 10px;" onclick="removeFromCart(${index})">Удалить</button></span>
            `;
            container.appendChild(div);
        });
    }

    document.getElementById('cart-total-sum').textContent = totalSum;
}

// Удаление из корзины (глобальная функция для onclick)
window.removeFromCart = function(index) {
    if (cart[index].quantity > 1) {
        cart[index].quantity--;
    } else {
        cart.splice(index, 1);
    }
    updateCartUI();
}

function toggleCart() {
    document.getElementById('cart-modal').classList.toggle('hidden');
}

// Оформление заказа
async function checkout() {
    const customerName = document.getElementById('customer-name').value.trim();
    if (!customerName) return alert('Введите ФИО клиента');
    if (cart.length === 0) return alert('Корзина пуста');

    // Формируем массив для отправки
    const items = cart.map(item => ({
        product_name: item.name,
        quantity: item.quantity,
        size: '38' // В реальном приложении размер должен выбираться на карточке. Ставим заглушку.
    }));

    try {
        const res = await fetch('/api/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ customer_fullname: customerName, items })
        });
        
        const data = await res.json();
        
        if (data.success) {
            alert(`Заказ №${data.order_number} успешно оформлен!`);
            cart = []; // Очищаем корзину
            updateCartUI();
            toggleCart();
            loadProducts(); // Обновляем остатки на витрине
        } else {
            alert('Ошибка: ' + (data.error || 'Не удалось оформить заказ'));
        }
    } catch (err) {
        alert('Ошибка сети: ' + err.message);
    }
}