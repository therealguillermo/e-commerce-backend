# Scripts Directory

This directory contains comprehensive development automation scripts for the Shop Edge multi-tenant e-commerce API. All scripts are designed to provide a seamless development experience with proper error handling, validation, and user-friendly output for building and managing e-commerce platforms.

## 🚀 Quick Reference

```bash
# Master script with all commands
./scripts/start.sh help

# Initial setup (first time only)
./scripts/start.sh setup

# Start development
./scripts/start.sh dev
```

## 📋 Available Scripts

### Master Script: `start.sh`
**Purpose**: Unified interface for all development operations

```bash
./scripts/start.sh [COMMAND] [SUBCOMMAND]
```

**Commands**:
- `setup` - Initial project setup
- `dev` - Start development server
- `build` - Build for production
- `clean` - Clean build artifacts
- `db:*` - Database operations
- `deploy` - Deploy to Cloudflare
- `help` - Show all commands

### Setup Script: `setup.sh`
**Purpose**: Complete initial project setup

```bash
./scripts/setup.sh
```

**What it does**:
- ✅ Validates Node.js version (v18+)
- ✅ Installs project dependencies
- ✅ Installs Wrangler CLI globally
- ✅ Verifies Cloudflare authentication
- ✅ Creates D1 database for multi-tenant e-commerce
- ✅ Generates and applies migrations
- ✅ Sets up tenant isolation and security
- ✅ Provides next steps for e-commerce development

**Prerequisites**:
- Node.js v18 or later
- Internet connection
- Cloudflare account
- Understanding of multi-tenant architecture

### Development Script: `dev.sh`
**Purpose**: Start development server with validation

```bash
./scripts/dev.sh
```

**Features**:
- Pre-flight dependency checks
- Cloudflare authentication verification
- Database existence validation
- Hot reload development server
- Real-time error reporting
- Multi-tenant e-commerce API testing
- Interactive Swagger UI with security documentation

**Output**: 
- Development server at `http://localhost:8787`
- API documentation at `http://localhost:8787/api/docs`
- Database studio at `https://local.drizzle.studio`
- Multi-tenant e-commerce endpoints ready for testing

### Database Script: `db.sh`
**Purpose**: Comprehensive database management

```bash
./scripts/db.sh [COMMAND]
```

**Commands**:
- `generate` - Generate migrations from schema
- `migrate` - Apply pending migrations
- `studio` - Open Drizzle Studio web interface
- `reset` - Reset database (⚠️ destructive)
- `seed` - Add sample data for testing
- `status` - Show database status

**Safety Features**:
- Interactive confirmation for destructive operations
- Clear warnings for data loss
- Database existence validation
- Multi-tenant data protection
- Error handling with helpful messages
- Tenant isolation verification

### Testing Scripts
**Purpose**: Comprehensive testing with Vitest framework

```bash
# Run all tests
npm test

# Run tests with interactive UI
npm run test:ui

# Run tests once (CI mode)
npm run test:run

# Run tests with coverage
npm run test:coverage
```

**Features**:
- **Vitest Framework**: Fast testing with Cloudflare Workers simulation
- **Full API Coverage**: All endpoints tested with various scenarios
- **Multi-Tenant Testing**: Tenant isolation and security validation
- **E-commerce Testing**: Product and category management testing
- **Interactive UI**: Visual test interface with `npm run test:ui`
- **Type Safety**: Tests run in actual Cloudflare Workers environment
- **Database Testing**: Full database operations with tenant isolation
- **Security Testing**: Authentication and authorization validation

### Deployment Script: `deploy.sh`
**Purpose**: Cloudflare Workers deployment management

```bash
./scripts/deploy.sh [COMMAND]
```

**Commands**:
- `deploy` - Deploy to production
- `preview` - Create preview deployment
- `status` - Show deployment status
- `logs` - Display real-time logs

**Process**:
1. Validates Cloudflare authentication
2. Builds project with esbuild
3. Validates build output
4. Deploys to Cloudflare Workers
5. Provides deployment confirmation

## 🛠 Script Architecture

### Design Principles
- **Unified Interface**: All operations through `start.sh`
- **Error Handling**: Comprehensive error checking and reporting
- **User Experience**: Color-coded output and clear messages
- **Safety**: Confirmation prompts for destructive operations
- **Validation**: Prerequisite checks before operations

### Error Handling
- **Exit on Error**: `set -e` for immediate failure
- **Validation**: Prerequisites checked before execution
- **User Feedback**: Clear error messages with solutions
- **Graceful Degradation**: Helpful suggestions for common issues

### Output Formatting
- **Colors**: Status indicators (green=success, red=error, yellow=warning, blue=info)
- **Headers**: Clear section separation
- **Progress**: Step-by-step operation feedback
- **Help**: Comprehensive command documentation

## 🔧 Customization

### Adding New Commands
1. Add command to `start.sh` case statement
2. Create handler function if needed
3. Update help documentation
4. Test with `./scripts/start.sh help`

### Modifying Existing Scripts
- All scripts include comprehensive documentation
- Comments explain each section's purpose
- Error handling is consistent across scripts
- Output formatting follows established patterns

## 📚 Usage Examples

### First Time Setup
```bash
# Complete setup from scratch
./scripts/start.sh setup

# Start development
./scripts/start.sh dev
```

### Daily Development
```bash
# Start development server
./scripts/start.sh dev

# Make database changes
./scripts/start.sh db:generate
./scripts/start.sh db:migrate

# View database
./scripts/start.sh db:studio
```

### Database Management
```bash
# Add sample data
./scripts/start.sh db:seed

# Check database status
./scripts/start.sh db:status

# Reset database (destructive)
./scripts/start.sh db:reset
```

### Deployment
```bash
# Deploy to production
./scripts/start.sh deploy

# Create preview deployment
./scripts/start.sh preview

# Check deployment status
./scripts/start.sh status
```

## 🚨 Safety Features

### Destructive Operations
- **Database Reset**: Interactive confirmation required
- **Deployment**: Build validation before deployment
- **Authentication**: Verified before sensitive operations

### Validation Checks
- **Dependencies**: Installed and up-to-date
- **Authentication**: Cloudflare login verified
- **Database**: Exists and properly configured
- **Build**: Compilation successful before deployment

### Error Recovery
- **Clear Messages**: Specific error descriptions
- **Solutions**: Suggested fixes for common issues
- **Documentation**: Links to relevant resources
- **Help**: Available via `./scripts/start.sh help`

## 🔍 Troubleshooting

### Common Issues
- **Permission Denied**: Run `chmod +x scripts/*.sh`
- **Command Not Found**: Ensure scripts are executable
- **Authentication Failed**: Run `wrangler login`
- **Database Errors**: Check with `./scripts/start.sh db:status`

### Getting Help
- **All Commands**: `./scripts/start.sh help`
- **Script Documentation**: Each script includes comprehensive headers
- **Error Messages**: Include specific solutions
- **Logs**: Check output for detailed error information

## 📖 Documentation

Each script includes:
- **Purpose**: Clear description of functionality
- **Usage**: Command syntax and examples
- **Prerequisites**: Required dependencies and setup
- **Output**: Expected results and side effects
- **Error Handling**: Safety features and error recovery
- **Examples**: Real-world usage scenarios

---

**Note**: All scripts are designed to be run from the project root directory. They include proper error handling and will provide helpful messages if something goes wrong.
