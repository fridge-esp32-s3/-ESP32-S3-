Page({
  data: {
    alarmList: [],
    hasAlarm: false
  },

  onShow() {
    this.loadAlarmList();
  },

  loadAlarmList() {
    const app = getApp();
    const list = app.globalData.alarmList || [];
    this.setData({
      alarmList: list,
      hasAlarm: list.length > 0
    });
  },

  clearAlarm() {
    wx.showModal({
      title: '确认清空',
      content: '确定要清空所有报警记录吗？',
      success: (res) => {
        if (res.confirm) {
          const app = getApp();
          app.clearAlarm();
          this.setData({
            alarmList: [],
            hasAlarm: false
          });
          wx.showToast({ title: '已清空', icon: 'success' });
        }
      }
    });
  },

  goHome() {
    wx.switchTab({
      url: '/pages/index/index'
    });
  }
});