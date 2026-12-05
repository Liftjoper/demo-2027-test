const express = require('express');
const { Pool } = require('pg');
const path = require('path');
const session = require('express-session');

const app = express();
const port = 3000;

// Подключение к вашей базе данных (из 1 модуля).
// ВАЖНО: Если у вас пароль отличается от 'postgres', замените его здесь!
const pool = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'postgres',
    password: '123', // или ваш пароль
    port: 5433,           // <-- ИЗМЕНИЛИ ПОРТ
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
    secret: 'chudo-obuv-secret',
    resave: false,
    saveUninitialized: true
}));

// --- ДОБАВИТЬ ВОТ ЭТОТ БЛОК ---
app.use((req, res, next) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    next();
});
// ------------------------------

// 1. Получить все товары (с подсчетом остатков и категориями)
app.get('/api/products', async (req, res) => {
    try {
        const { search, category, sort } = req.query;
        let query = `
            SELECT p.id, p.name, p.price, p.image_path, p.description,
                   c.name as category_name, m.name as manufacturer,
                   COALESCE(SUM(si.quantity), 0) as total_stock
            FROM products p
            JOIN subcategories sc ON p.subcategory_id = sc.id
            JOIN categories c ON sc.category_id = c.id
            JOIN manufacturers m ON p.manufacturer_id = m.id
            LEFT JOIN stock_items si ON si.product_id = p.id
        `;
        const params = [];
        const conditions = [];

        if (search) {
            params.push(`%${search}%`);
            conditions.push(`p.name ILIKE $${params.length}`);
        }
        if (category && category !== 'all') {
            params.push(category);
            conditions.push(`c.name = $${params.length}`);
        }

        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }

        query += ' GROUP BY p.id, c.name, m.name';

        if (sort === 'price_asc') query += ' ORDER BY p.price ASC';
        else if (sort === 'price_desc') query += ' ORDER BY p.price DESC';
        else query += ' ORDER BY p.name ASC';

        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 2. Авторизация по логину (без пароля)
app.post('/api/login', async (req, res) => {
    const { login } = req.body;
    try {
        const result = await pool.query(`
            SELECT u.*, r.name as role_name 
            FROM users u 
            JOIN roles r ON u.role_id = r.id 
            WHERE u.login = $1
        `, [login]);
        
        if (result.rows.length > 0) {
            req.session.user = result.rows[0];
            res.json({ success: true, user: result.rows[0] });
        } else {
            res.status(401).json({ success: false, message: 'Пользователь не найден' });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 3. Получить текущего пользователя
app.get('/api/me', (req, res) => {
    if (req.session.user) {
        res.json({ user: req.session.user });
    } else {
        res.json({ user: null });
    }
});

// 4. Выход
app.get('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// 5. Оформление заказа
app.post('/api/orders', async (req, res) => {
    const { customer_fullname, items } = req.body;
    const client = await pool.connect();
    
    try {
        await client.query('BEGIN');
        
        // Генерируем новый номер заказа
        const orderNumRes = await client.query('SELECT COALESCE(MAX(order_number), 0) + 1 as next_num FROM orders');
        const orderNumber = orderNumRes.rows[0].next_num;
        
        const fioParts = customer_fullname.split(' ');
        const lastName = fioParts[0] || '';
        const firstName = fioParts[1] || '';
        const middleName = fioParts[2] || '';

        const orderRes = await client.query(`
            INSERT INTO orders (order_number, order_date, customer_last_name, customer_first_name, customer_middle_name)
            VALUES ($1, CURRENT_DATE, $2, $3, $4) RETURNING id
        `, [orderNumber, lastName, firstName, middleName]);
        
        const orderId = orderRes.rows[0].id;

        for (let item of items) {
            // Находим id товарной позиции (stock_item)
            const siRes = await client.query(`
                SELECT si.id, p.price 
                FROM stock_items si 
                JOIN products p ON si.product_id = p.id 
                WHERE p.name = $1 AND si.size_id = (SELECT id FROM sizes WHERE value = $2)
            `, [item.product_name, item.size]);
            
            if (siRes.rows.length > 0) {
                const stockItemId = siRes.rows[0].id;
                const price = siRes.rows[0].price;
                
                await client.query(`
                    INSERT INTO order_items (order_id, stock_item_id, quantity, unit_price)
                    VALUES ($1, $2, $3, $4)
                `, [orderId, stockItemId, item.quantity, price]);
                
                // Уменьшаем остаток на складе
                await client.query(`
                    UPDATE stock_items SET quantity = quantity - $1 WHERE id = $2
                `, [item.quantity, stockItemId]);
            }
        }
        
        await client.query('COMMIT');
        res.json({ success: true, order_number: orderNumber });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

// 6. Получить список заказов (для менеджера/админа)
app.get('/api/orders', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT o.id, o.order_number, o.order_date, o.customer_last_name, o.customer_first_name, o.customer_middle_name,
                   SUM(oi.quantity * oi.unit_price) as total_sum
            FROM orders o
            LEFT JOIN order_items oi ON o.id = oi.order_id
            GROUP BY o.id
            ORDER BY o.order_date DESC
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.listen(port, () => {
    console.log(`Сервер запущен: http://localhost:${port}`);
});