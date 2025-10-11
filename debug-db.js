// Simple debug script to test database connection
const { drizzle } = require('drizzle-orm/d1');
const { sql } = require('drizzle-orm');

// Test database connection
async function testDB() {
  try {
    // This would be called from within the worker context
    console.log('Testing database connection...');
    
    // Test a simple query
    const result = await db.execute(sql`SELECT 1 as test`);
    console.log('Database test result:', result);
    
    // Test if users table exists
    const usersTable = await db.execute(sql`SELECT name FROM sqlite_master WHERE type='table' AND name='users'`);
    console.log('Users table exists:', usersTable);
    
    // Test if tenants table exists
    const tenantsTable = await db.execute(sql`SELECT name FROM sqlite_master WHERE type='table' AND name='tenants'`);
    console.log('Tenants table exists:', tenantsTable);
    
  } catch (error) {
    console.error('Database test error:', error);
  }
}

testDB();
