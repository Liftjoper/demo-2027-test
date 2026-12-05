const { Pool } = require('pg');

const pool = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'postgres',
    password: 'postgres', // если не сработает, попробуйте 123456, admin
    port: 5433,           // <-- ИЗМЕНИЛИ ПОРТ НА 5433
});

pool.query('SELECT NOW()', (err, res) => {
    if (err) {
        console.error('❌ ОШИБКА ПОДКЛЮЧЕНИЯ:', err.message);
    } else {
        console.log('✅ УСПЕХ! Подключение к базе работает.');
    }
    pool.end();
});