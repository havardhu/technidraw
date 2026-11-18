import React from 'react';
import { createRoot } from 'react-dom/client';
import './ui/styles.css';
import './app.css';
import { PlanApp } from './App.jsx';

createRoot(document.getElementById('root')).render(<PlanApp />);
