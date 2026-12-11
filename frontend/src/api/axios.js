import axios from 'axios';

// 1. Get the raw host from the environment
const rawHost = import.meta.env.VITE_API_URL;

// 2. Build the full URL properly
const baseURL = rawHost 
  ? (rawHost.includes('onrender.com') 
      ? `https://${rawHost}/api` 
      : `https://${rawHost}.onrender.com/api`) // Force the suffix if missing
  : 'http://localhost:5000/api';

const instance = axios.create({
  baseURL: baseURL,
});

// Attach token
instance.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

instance.interceptors.response.use(
  (response) => response,
  (error) => {
    const isExpiredAuth = error.response?.status === 401 && [
      'Token is not valid',
      'No token, authorization denied'
    ].includes(error.response?.data?.message);

    if (isExpiredAuth && localStorage.getItem('token')) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.dispatchEvent(new Event('bloom:session-expired'));
    }

    return Promise.reject(error);
  }
);

export default instance;
