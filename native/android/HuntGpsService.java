package ee.parnjoe.jaht;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import org.json.JSONObject;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class HuntGpsService extends Service implements LocationListener {
    static final String ENDPOINT="https://asvbfhbmegmeuvvtgvor.supabase.co/functions/v1/hunt-code";
    static final String KEY="sb_publishable_GePSWnsWvbopoIXayzQwJQ_LKSxd_LW";
    private static final String STOP="ee.parnjoe.jaht.STOP_GPS";
    private static final String CHANNEL="hunt_gps";
    private static volatile HuntGpsService instance;
    private static volatile long lastSent;
    private static final AtomicLong generation=new AtomicLong();
    static long nextGeneration() { return generation.incrementAndGet(); }
    static boolean currentGeneration(long value) { return value==generation.get(); }
    static void cancelGeneration(long value) { generation.compareAndSet(value,value+1); }
    static boolean activeFor(long value) {
        HuntGpsService service=instance;
        return service!=null && service.startedGeneration==value && service.running
            && System.currentTimeMillis()<service.expires;
    }
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Runnable expire=()->finishSharing(true);
    private LocationManager location;
    private volatile long expires,startedGeneration;
    private volatile boolean running;
    private boolean busy, stopping;
    private long lastAttempt;
    private String token;

    static boolean active() {
        HuntGpsService service=instance;
        return service!=null && service.running && System.currentTimeMillis()<service.expires;
    }
    static long sentAt() {return lastSent;}
    static void requestStop() {
        generation.incrementAndGet();
        HuntGpsService service=instance;
        if(service!=null) {service.running=false; service.main.post(()->service.finishSharing(true));}
    }

    @Override public IBinder onBind(Intent intent) {return null;}

    @Override public int onStartCommand(Intent intent,int flags,int startId) {
        if(intent==null || STOP.equals(intent.getAction())) {
            if(running) finishSharing(true);
            else if(!stopping) stopSelf();
            return START_NOT_STICKY;
        }
        String t=intent.getStringExtra("token");
        intent.removeExtra("token");
        if(running||stopping) return START_NOT_STICKY;
        long expiry=intent.getLongExtra("expires",0);
        long requestedGeneration=intent.getLongExtra("generation",-1);
        if(t==null || requestedGeneration!=generation.get() || System.currentTimeMillis()>=expiry) {
            stopSelf();return START_NOT_STICKY;
        }
        token=t;expires=expiry;lastSent=0;
        try {
            Notification n=notification();
            if(Build.VERSION.SDK_INT>=29) startForeground(842,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            else startForeground(842,n);
            location=getSystemService(LocationManager.class);
            location.requestLocationUpdates(LocationManager.GPS_PROVIDER,5000,0,this,Looper.getMainLooper());
            startedGeneration=requestedGeneration;running=true;instance=this;
            main.postDelayed(expire,Math.max(0,expires-System.currentTimeMillis()));
        } catch(RuntimeException ignored) { finishSharing(false); }
        return START_NOT_STICKY;
    }

    private Notification notification() {
        NotificationManager manager=getSystemService(NotificationManager.class);
        if(Build.VERSION.SDK_INT>=26) manager.createNotificationChannel(new NotificationChannel(CHANNEL,"Jahiaegne asukoha jagamine",NotificationManager.IMPORTANCE_LOW));
        PendingIntent stop=PendingIntent.getService(this,842,
            new Intent(this,HuntGpsService.class).setAction(STOP),
            PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder builder=(Build.VERSION.SDK_INT>=26?new Notification.Builder(this,CHANNEL):new Notification.Builder(this))
            .setContentTitle("Pärnjõe jagab sinu asukohta")
            .setContentText("Ainult käimasoleva jahi osalejatele")
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .addAction(new Notification.Action.Builder(null,"Peata jagamine",stop).build());
        if(Build.VERSION.SDK_INT>=31) builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return builder.build();
    }

    @Override public void onLocationChanged(Location fix) {
        long now=System.currentTimeMillis(),mono=SystemClock.elapsedRealtime();
        if(!running||busy||mono-lastAttempt<4500) return;
        if(now>=expires) {finishSharing(true);return;}
        if(fix.getElapsedRealtimeNanos()<=0||
            SystemClock.elapsedRealtimeNanos()-fix.getElapsedRealtimeNanos()>15_000_000_000L ||
            fix.getTime()<now-15000 || fix.getTime()>now+3000) return;
        lastAttempt=mono;busy=true;
        final String secret=token;
        worker.execute(()->{
            int result=0;
            long ts=fix.getTime();
            if(running && System.currentTimeMillis()<expires && System.currentTimeMillis()-ts<15000)
                result=post("gps_share",secret,fix);
            int code=result;
            main.post(()->{
                busy=false;
                if(!running)return;
                if(code>=200&&code<300) lastSent=System.currentTimeMillis();
                else if(code==400||code==401||code==403||code==404||code==409||code==410||code==422)
                    finishSharing(true);
            });
        });
    }

    private void finishSharing(boolean notify) {
        if(stopping) return;
        stopping=true;running=false;main.removeCallbacks(expire);
        if(location!=null)location.removeUpdates(this);
        String secret=token;token=null;
        if(notify && secret!=null) worker.execute(()->{
            post("gps_stop",secret,null);
            main.post(this::terminate);
        });
        else terminate();
    }

    private void terminate() {
        stopForeground(true);
        stopSelf();
    }

    private static String iso(long timestamp) {
        SimpleDateFormat f=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.ROOT);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(timestamp));
    }

    private int post(String action,String secret,Location fix) {
        HttpURLConnection conn=null;
        try {
            JSONObject body=new JSONObject().put("action",action).put("token",secret);
            if(fix!=null) body.put("lon",fix.getLongitude()).put("lat",fix.getLatitude())
                .put("at",iso(fix.getTime()));
            byte[] data=body.toString().getBytes(StandardCharsets.UTF_8);
            conn=(HttpURLConnection)new URL(ENDPOINT).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(4000);conn.setReadTimeout(4000);
            conn.setRequestMethod("POST");conn.setDoOutput(true);conn.setUseCaches(false);
            conn.setRequestProperty("Content-Type","application/json");
            conn.setRequestProperty("apikey",KEY);conn.setFixedLengthStreamingMode(data.length);
            try(java.io.OutputStream out=conn.getOutputStream()) {out.write(data);}
            return conn.getResponseCode();
        } catch(Exception ignored) {return 0;}
        finally {if(conn!=null)conn.disconnect();}
    }

    @Override public void onDestroy() {
        running=false;token=null;main.removeCallbacksAndMessages(null);
        if(location!=null)location.removeUpdates(this);
        worker.shutdownNow();if(instance==this)instance=null;
        super.onDestroy();
    }
}
