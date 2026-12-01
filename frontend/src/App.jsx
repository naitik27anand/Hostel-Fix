import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import AppRoutes from './routes/AppRoutes';
import { AIRepairCursor } from './components/common';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AIRepairCursor />
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
