# ⚡ AI-Based Energy Consumption Analyzer & Bill Generator

An interactive web application designed to analyze electricity consumption and estimate electricity bills. The project provides a user-friendly interface for understanding energy usage and managing consumption-related information through database integration.

## 🚀 Overview

The **AI-Based Energy Consumption Analyzer & Bill Generator** aims to make electricity consumption analysis easier by providing a digital platform for recording, analyzing, and estimating energy usage and electricity costs.

The application combines frontend web technologies with Supabase database integration to provide an interactive and organized experience.

## ✨ Features

- **Energy Consumption Analysis:** Analyze electricity consumption information.
- **Electricity Bill Estimation:** Estimate electricity costs based on the available consumption and tariff information.
- **Interactive Interface:** Simple and user-friendly web interface.
- **Database Integration:** Supabase integration for database operations.
- **Responsive Design:** Access the application through a browser on different screen sizes.
- **Structured Database:** SQL schema for organizing application data.
- **Deployment Support:** GitHub Actions workflow for GitHub Pages deployment.

## 🛠️ Technologies Used

| Technology | Purpose |
|---|---|
| HTML5 | Webpage structure |
| CSS3 | Styling and responsive layout |
| JavaScript | Application functionality |
| Supabase | Backend and database integration |
| SQL | Database schema |
| Git & GitHub | Version control |
| GitHub Actions | Deployment automation |

## 📂 Project Structure

```text
AI-BASED-ENERGY-CONSUMPTION-ANLAYZER-BILL-GENERATOR/
│
├── .github/
│   └── workflows/
│
├── index.html
├── style.css
├── app.js
├── db.js
├── supabase_schema.sql
├── SUPABASE_SETUP.md
├── .gitignore
└── README.md
```

## ⚙️ Installation and Setup

### Prerequisites

- A modern web browser
- Visual Studio Code (recommended)
- Git
- A Supabase account

### 1. Clone the Repository

```bash
git clone https://github.com/Manasvi1708/AI-BASED-ENERGY-CONSUMPTION-ANLAYZER-BILL-GENERATOR.git
```

### 2. Navigate to the Project

```bash
cd AI-BASED-ENERGY-CONSUMPTION-ANLAYZER-BILL-GENERATOR
```

### 3. Configure Supabase

1. Create a project in Supabase.
2. Open the SQL Editor.
3. Execute the SQL statements from `supabase_schema.sql`.
4. Configure the required Supabase project details as explained in `SUPABASE_SETUP.md`.
5. Verify that the database connection works correctly.

**Security Note:** Never upload private API keys, service-role keys, or database passwords to a public GitHub repository. Use only appropriately restricted public credentials in browser-side code.

### 4. Run the Application

Open the project folder in Visual Studio Code.

Use the Live Server extension to launch `index.html` in your browser.

Alternatively, open `index.html` directly if the application does not require a local development server.

## 🗄️ Database

The project uses Supabase for backend and database integration.

The database schema is available in:

```text
supabase_schema.sql
```

Refer to `SUPABASE_SETUP.md` for database configuration instructions.

## 🌐 Deployment

The repository includes a GitHub Actions workflow for GitHub Pages deployment.

To deploy:

1. Open the repository on GitHub.
2. Navigate to Settings → Pages.
3. Select GitHub Actions as the deployment source.
4. Push the latest changes to the configured branch.
5. Check the Actions tab to verify deployment.

## 🔮 Future Enhancements

- Detailed energy consumption dashboards.
- Historical electricity usage analysis.
- Interactive consumption charts.
- Improved bill estimation and tariff configuration.
- Energy-saving recommendations.
- Enhanced mobile responsiveness.
- More detailed reporting features.

## 👩‍💻 Author

**Manasvi Mahesh Gome**

Computer Engineering Student

- GitHub: [@Manasvi1708](https://github.com/Manasvi1708)

## 📄 License

This project is developed for educational and learning purposes.

---

⭐ If you find this project interesting, consider giving the repository a star!
