import { defineStore } from 'pinia';
import { ref } from 'vue';
import axios from 'axios';

export const useAuthStore = defineStore('auth', () => {
  const user = ref(JSON.parse(localStorage.getItem('user')) || null);

  const login = (userData) => {
    const { accessToken, refreshToken, ...info } = userData;
    user.value = info;
    localStorage.setItem('user', JSON.stringify(info));
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem('refreshToken');
    if (refreshToken) {
      await axios.post('http://localhost:3000/api/logout', { refreshToken }).catch(() => {});
    }
    user.value = null;
    localStorage.removeItem('user');
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
  };

  return { user, login, logout };
});