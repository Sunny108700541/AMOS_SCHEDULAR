# Job Scheduler Backend

A comprehensive job scheduling system built with Node.js, Express, and SQLite for managing employee expense transactions.

## Features

- **Transaction Processing**: CSV upload and processing with validation
- **Job Scheduling**: Automated daily/monthly processing with node-cron
- **Message Queuing**: RabbitMQ integration for distributed processing
- **Database Management**: SQLite with comprehensive schema and models
- **RESTful APIs**: Complete CRUD operations for all entities
- **Export System**: CSV export generation with job tracking
- **Audit Trail**: Complete job history and status tracking

## Quick Start

### 1. Install Dependencies
\`\`\`bash
npm install
\`\`\`

### 2. Environment Setup
\`\`\`bash
cp .env.example .env
# Edit .env with your configuration
\`\`\`

### 3. Initialize Database
\`\`\`bash
npm run init-db
\`\`\`

### 4. Seed Sample Data
\`\`\`bash
npm run seed
\`\`\`

### 5. Start Development Server
\`\`\`bash
npm run dev
\`\`\`

## Database Schema

### Core Tables
- **employees**: Employee information and department mapping
- **cards**: Credit card assignments to employees
- **transactions**: Raw transaction data with processing status
- **employee_monthly_expenses**: Aggregated monthly expense summaries
- **jobs**: Job execution audit trail
- **exports**: Export file tracking
- **merchant_category_rules**: Merchant categorization rules

### Key Relationships
- Cards belong to employees (many-to-one)
- Transactions reference both employees and cards
- Monthly expenses aggregate transactions by employee/month
- Jobs track all processing activities
- Exports link to jobs for file generation

## API Endpoints

### Authentication
- `POST /api/auth/login` - User authentication
- `POST /api/auth/logout` - User logout

### Employees
- `GET /api/employees` - List all employees
- `POST /api/employees` - Create new employee
- `GET /api/employees/:id` - Get employee details
- `PUT /api/employees/:id` - Update employee
- `DELETE /api/employees/:id` - Delete employee

### Cards
- `GET /api/cards` - List all cards
- `POST /api/cards` - Create new card
- `GET /api/cards/:id` - Get card details
- `PUT /api/cards/:id` - Update card
- `DELETE /api/cards/:id` - Delete card

### Transactions
- `GET /api/transactions` - List transactions with filters
- `POST /api/transactions` - Create transaction
- `GET /api/transactions/:id` - Get transaction details
- `PUT /api/transactions/:id/status` - Update transaction status
- `PUT /api/transactions/:id/employee` - Reassign employee

### Jobs & Processing
- `POST /api/upload` - Upload CSV file for processing
- `POST /api/jobs/ingest/adhoc` - Trigger manual ingest
- `GET /api/jobs/:id/status` - Get job status
- `GET /api/jobs` - List all jobs

### Exports
- `GET /api/export` - Generate export (returns job_id)
- `GET /api/exports/:id` - Get export file URL

### Analytics
- `GET /api/employee-expenses` - Monthly aggregated expenses
- `GET /api/dashboard/stats` - Dashboard statistics

## Job Processing Flow

1. **File Upload**: CSV files uploaded via `/api/upload`
2. **Job Creation**: System creates job record and queues processing
3. **Ingest Worker**: Processes CSV, validates, and stores transactions
4. **Aggregation**: Monthly totals calculated and stored
5. **Export Generation**: On-demand CSV exports with job tracking

## Development

### Database Operations
\`\`\`bash
# Initialize fresh database
npm run init-db

# Seed with sample data
npm run seed

# Reset database (careful!)
rm data/scheduler.db && npm run init-db && npm run seed
\`\`\`

### Testing
\`\`\`bash
# Run tests
npm test

# Run with coverage
npm run test:coverage
\`\`\`

### Logging
- Application logs stored in `logs/app.log`
- Console output in development mode
- Structured JSON logging in production

## Production Deployment

### Environment Variables
Ensure all production environment variables are set:
- `NODE_ENV=production`
- `JWT_SECRET` (strong secret key)
- `RABBITMQ_URL` (production RabbitMQ instance)
- Database and file paths

### Process Management
Use PM2 or similar for process management:
\`\`\`bash
pm2 start ecosystem.config.js
\`\`\`

### Database Backup
Regular SQLite database backups recommended:
\`\`\`bash
# Backup database
cp data/scheduler.db backups/scheduler_$(date +%Y%m%d_%H%M%S).db
\`\`\`

## Architecture Notes

- **Modular Design**: Separate models, controllers, and services
- **Error Handling**: Comprehensive error handling with proper HTTP status codes
- **Validation**: Input validation on all endpoints
- **Security**: JWT authentication, input sanitization, CORS configuration
- **Scalability**: Message queue architecture supports horizontal scaling
- **Monitoring**: Built-in health checks and metrics endpoints
