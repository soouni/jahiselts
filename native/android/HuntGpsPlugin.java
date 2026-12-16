package ee.parnjoe.jaht;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(name="HuntGps", permissions={
    @Permission(alias="location", strings={Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}),
    @Permission(alias="notice", strings={Manifest.permission.POST_NOTIFICATIONS})
})
public final class HuntGpsPlugin extends Plugin {
    @PluginMethod public void start(PluginCall call) {
        if (!valid(call)) return;
        call.getData().put("__nativeGpsGeneration", HuntGpsService.nextGeneration());
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "locationResult");
        } else requireNotice(call);
    }

    @PermissionCallback private void locationResult(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("Täpse asukoha luba puudub."); return;
        }
        if (valid(call)) requireNotice(call);
    }

    private void requireNotice(PluginCall call) {
        if (Build.VERSION.SDK_INT>=33 && getPermissionState("notice")!=PermissionState.GRANTED) {
            requestPermissionForAlias("notice", call, "noticeResult");
        } else noticeResult(call);
    }

    @PermissionCallback private void noticeResult(PluginCall call) {
        if (!NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) {
            call.reject("Jagamiseks luba Pärnjõe äpi märguanded."); return;
        }
        if (valid(call)) launch(call);
    }

    private boolean valid(PluginCall call) {
        Object rawExpiry=call.getData().opt("expiresAt");
        double expiry=rawExpiry instanceof Number?((Number)rawExpiry).doubleValue():Double.NaN;
        if (!HuntGpsService.ENDPOINT.equals(call.getString("endpoint")) ||
            !HuntGpsService.KEY.equals(call.getString("key")) ||
            !Double.isFinite(expiry) || expiry<=System.currentTimeMillis() ||
            call.getString("token","").isEmpty() || call.getString("token","").length()>1600) {
            call.reject("Jahi asukoha jagamise seanss ei kehti."); return false;
        }
        return true;
    }

    private void launch(PluginCall call) {
        Long generation=call.getLong("__nativeGpsGeneration");
        if (generation==null || !HuntGpsService.currentGeneration(generation)) {
            call.reject("Jahi asukoha jagamine katkestati."); return;
        }
        Intent intent=new Intent(getContext(), HuntGpsService.class)
            .putExtra("token",call.getString("token"))
            .putExtra("generation",generation.longValue())
            .putExtra("expires",((Number)call.getData().opt("expiresAt")).longValue());
        try {
            ContextCompat.startForegroundService(getContext(),intent);
            awaitStarted(call,generation,20);
        } catch (RuntimeException error) { call.reject("Asukoha jagamist ei saanud käivitada."); }
    }

    private void awaitStarted(PluginCall call,long generation,int remaining) {
        if (HuntGpsService.activeFor(generation)) { call.resolve(result()); return; }
        if (!HuntGpsService.currentGeneration(generation) || remaining==0) {
            HuntGpsService.cancelGeneration(generation);
            call.reject("Asukoha jagamist ei saanud käivitada."); return;
        }
        new Handler(Looper.getMainLooper()).postDelayed(()->awaitStarted(call,generation,remaining-1),100);
    }

    @PluginMethod public void stop(PluginCall call) {
        HuntGpsService.requestStop();
        call.resolve();
    }

    @PluginMethod public void status(PluginCall call) { call.resolve(result()); }

    private JSObject result() {
        JSObject result=new JSObject();
        result.put("active",HuntGpsService.active());
        result.put("sentAt",HuntGpsService.sentAt());
        return result;
    }
}
